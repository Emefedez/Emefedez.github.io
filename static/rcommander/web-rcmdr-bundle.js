(function () {
  'use strict';
  const __modules = Object.create(null);
  const __cache = Object.create(null);

  function __posixDir(p) {
    const i = p.lastIndexOf('/');
    return i > 0 ? p.slice(0, i) : '';
  }
  function __posixJoin(...parts) {
    const segs = parts.join('/').split('/');
    const out = [];
    for (const s of segs) {
      if (!s || s === '.') continue;
      if (s === '..') out.pop();
      else out.push(s);
    }
    return out.join('/');
  }

  const __builtins = {
    'node:path': { join: __posixJoin, dirname: __posixDir, basename: (p) => String(p).split('/').pop() },
    'path': { join: __posixJoin, dirname: __posixDir, basename: (p) => String(p).split('/').pop() },
    'node:crypto': {
      randomBytes(n) {
        const arr = new Uint8Array(n);
        if (globalThis.crypto && globalThis.crypto.getRandomValues) globalThis.crypto.getRandomValues(arr);
        else for (let i = 0; i < n; i++) arr[i] = Math.floor(Math.random() * 256);
        return {
          toString(enc) { return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join(''); }
        };
      }
    }
  };

  function __resolve(fromId, req) {
    if (__builtins[req]) return req;
    const base = req.startsWith('.') ? __posixJoin(__posixDir(fromId), req) : __posixJoin(req);
    if (__modules[base]) return base;
    if (__modules[base + '.js']) return base + '.js';
    if (__modules[base + '.json']) return base + '.json';
    if (__modules[base + '/index.js']) return base + '/index.js';
    throw new Error('Cannot resolve module ' + req + ' from ' + fromId + ' (tried ' + base + ')');
  }

  function __require(fromId, req) {
    if (__builtins[req]) return __builtins[req];
    const id = __resolve(fromId, req);
    if (__cache[id]) return __cache[id].exports;
    const mod = { exports: {} };
    __cache[id] = mod;
    const fn = __modules[id];
    fn((r) => __require(id, r), mod, mod.exports, id, __posixDir(id));
    return mod.exports;
  }

  __modules["vendor/rcmdr/catalog/common.js"] = function(require, module, exports, __filename, __dirname) {
// Field definitions shared by many commands.
const alt = (neg = 'Difference < 0', pos = 'Difference > 0') => ({
  k: 'alt', type: 'choice', label: 'Alternative hypothesis',
  choices: [['two.sided', 'Two-sided'], ['less', neg], ['greater', pos]]
});
const conf = { k: 'conf', type: 'num', label: 'Confidence level', def: '0.95', min: 0.0001, max: 0.9999 };
const numVar = (k = 'x', label = 'Variable (pick one)', extra = {}) => ({ k, type: 'var', kind: 'numeric', label, ...extra });
const numVars = (k = 'xs', label = 'Variables (pick one or more)', min = 1, extra = {}) =>
  ({ k, type: 'var', kind: 'numeric', multi: true, min, label, ...extra });
const factor = (k = 'g', label = 'Factor (pick one)', extra = {}) => ({ k, type: 'var', kind: 'factor', label, ...extra });
const factors = (k = 'gs', label = 'Factors (pick one or more)', min = 1, extra = {}) =>
  ({ k, type: 'var', kind: 'factor', multi: true, min, label, ...extra });
const groups = (k = 'g', label = 'Plot by groups (optional)') => ({ k, type: 'var', kind: 'factor', optional: true, label });
const twoLevel = (k = 'g', label = 'Groups (pick one two-level factor)', extra = {}) => ({ k, type: 'var', kind: 'twolevel', label, ...extra });
const anyVar = (k, label, extra = {}) => ({ k, type: 'var', kind: 'any', label, ...extra });
const newName = (k, prefix, label = 'Name for the new object') =>
  ({ k, type: 'name', label, def: c => c.fresh(prefix) });

// Rcmdr's "Plot Labels": blank or <auto> keeps R's automatic label.
const labelDefs = {
  xlab: ['x-axis label', 'Etiqueta x'], ylab: ['y-axis label', 'Etiqueta y'], main: ['Graph title', 'Título']
};
const labelFields = (keys = ['xlab', 'ylab', 'main']) => keys.map(k => ({
  k, type: 'text', optional: true, def: '<auto>', label: labelDefs[k][0], sample: labelDefs[k][1]
}));
const given = value => value !== undefined && value.trim() !== '' && value.trim() !== '<auto>';
const labelArgs = (v, keys = ['xlab', 'ylab', 'main'], names = {}) =>
  keys.filter(k => given(v[k])).map(k => `, ${names[k] || k} = ${JSON.stringify(v[k].trim())}`).join('');
const identifyField = { k: 'idn', type: 'num', int: true, min: 0, def: '0', label: 'Number of points to identify' };

module.exports = { labelFields, labelArgs, given, identifyField, alt, conf, numVar, numVars, factor, factors, groups, twoLevel, anyVar, newName };

  };
  __modules["vendor/rcmdr/catalog/data.js"] = function(require, module, exports, __filename, __dirname) {
const { rs, rbool, S, typedVector, isSyntactic } = require('../lib/rhelpers');

// Each dialog has the fields of its Rcmdr counterpart (same labels, defaults and order) and writes the same R code.
// What Rcmdr asks in a second window after OK (a file to open, level names...) is asked in `after`.
const SAME = '<same as active data set>';
const nameOr = keep => new RegExp(`^(${keep}|([A-Za-z]|\\.(?![0-9]))[A-Za-z0-9._]*)$`);
const newDataSetName = (label = 'Name for new data set') =>
  ({ k: 'name', type: 'text', label, def: SAME, pattern: nameOr(SAME), error: 'Enter a valid R name.' });
const targetOf = (v, c) => (v.name.trim() === SAME ? c.ds : v.name.trim());
const dsEntry = (label = 'Enter name for data set:') => ({ k: 'name', type: 'name', label, def: 'Dataset' });
const check = (k, text, on = false) => ({ k, type: 'flags', label: '', items: [[k, text, on]] });
const OR = k => ({ k, type: 'note', label: '   OR' });
const quoted = names => `c(${names.map(n => `"${n}"`).join(',')})`;
// Rcmdr's getCases(): the rows typed (numbers or names, separated by spaces) are matched against the row names.
const caseList = text => `c(${(text.match(/"[^"]*"|'[^']*'|\S+/g) || []).map(x => `'${x.replace(/^["']|["']$/g, '')}'`).join(', ')})`;
const pickFile = async (ui, title, filters, mode = 'open', def) => ui.file({ mode, filters, def }, ui.t(title));

module.exports = {
  // Rcmdr opens its data editor after asking the name; here the editor is a few input boxes.
  newDataSet: { ds: false, activeDataset: v => v.name,
    fields: [dsEntry()],
    async after(v, ui) {
      const names = await ui.text({ label: ui.t('Variable names separated by commas'), def: 'x, y',
        validate: s => s.split(',').map(x => x.trim()).filter(Boolean).every(isSyntactic) ? undefined : ui.t('Enter a valid R name.') });
      if (names === undefined) return false;
      const columns = [];
      for (const name of names.split(',').map(s => s.trim()).filter(Boolean)) {
        const text = await ui.text({ label: ui.t('Values of {0}, separated by commas', name), def: '',
          validate: s => s.trim() ? undefined : ui.t('A value is required.') });
        if (text === undefined) return false;
        columns.push([name, typedVector(text)]);
      }
      if (new Set(columns.map(c => c[1].count)).size > 1) {
        await ui.vscode.window.showErrorMessage(ui.t('All variables need the same number of values.'));
        return false;
      }
      v.columns = columns;
      return true;
    },
    code: v => `${v.name} <- data.frame(${v.columns.map(([n, col]) => `${S(n)} = ${col.code}`).join(', ')}, check.names = FALSE)` },
  // As Rcmdr: no dialog, a file chooser and load().
  loadDataSet: { ds: false, detectNew: true,
    async after(v, ui) {
      v.file = await pickFile(ui, 'Select the file to load', { 'R Data Files': ['RData', 'rda', 'Rda', 'RDA'], 'All Files': ['*'] });
      return Boolean(v.file);
    },
    code: v => `load(${rs(v.file)})` },
  mergeDataSets: { ds: false, activeDataset: v => v.name,
    fields: [{ k: 'name', type: 'name', label: 'Name for merged data set:  ', def: 'MergedDataset' },
      { k: 'first', type: 'dataset', label: 'First Data Set (pick one)' },
      { k: 'second', type: 'dataset', label: 'Second Data Set (pick one)' },
      { k: 'direction', type: 'choice', label: 'Direction of Merge', choices: [['rows', 'Merge rows'], ['columns', 'Merge columns']] },
      check('common', 'Merge only common\nrows or columns')],
    check: v => (v.first === v.second ? 'You cannot merge a data set with itself.' : undefined),
    code: v => v.direction === 'rows'
      ? `${v.name} <- mergeRows(${v.first}, ${v.second}, common.only=${rbool(v.common.common)})`
      : [`${v.name} <- merge(${v.first}, ${v.second}, all=${rbool(!v.common.common)}, by="row.names")`,
        `rownames(${v.name}) <- ${v.name}$Row.names`, `${v.name}$Row.names <- NULL`].join('\n') },

  readDataSet: { ds: false, activeDataset: v => v.name,
    fields: [dsEntry(),
      check('header', 'Variable names in file:', true),
      check('factors', 'Convert character variables to factors', true),
      { k: 'na', type: 'text', label: 'Missing data indicator:', def: 'NA' },
      { k: 'location', type: 'choice', label: 'Location of Data File', choices: [['local', 'Local file system'], ['clipboard', 'Clipboard'], ['url', 'Internet URL']] },
      { k: 'delimiter', type: 'choice', label: 'Field Separator', choices: [['whitespace', 'White space'], ['commas', 'Commas [,]'], ['semicolons', 'Semicolons [;]'], ['tabs', 'Tabs'], ['other', 'Other']] },
      { k: 'other', type: 'text', label: '    Specify:', def: '', optional: true, when: v => v.delimiter === 'other' },
      { k: 'decimal', type: 'choice', label: 'Decimal-Point Character', choices: [['period', 'Period [.]'], ['comma', 'Comma [,]']] }],
    async after(v, ui) {
      if (v.location === 'local') v.file = await pickFile(ui, 'Select the text file', { 'Text Files': ['txt', 'TXT', 'dat', 'DAT', 'csv', 'CSV'], 'All Files': ['*'] });
      else if (v.location === 'url') v.file = await ui.text({ label: ui.t('Internet URL'), def: '' });
      else v.file = 'clipboard';
      return Boolean(v.file);
    },
    code(v) {
      const sep = { whitespace: '', commas: ',', semicolons: ';', tabs: '\\t' }[v.delimiter] ?? v.other;
      return `${v.name} <- read.table("${v.file}", header=${rbool(v.header.header)}, stringsAsFactors=${rbool(v.factors.factors)}, sep="${sep}", ` +
        `na.strings="${v.na}", dec="${v.decimal === 'period' ? '.' : ','}", strip.white=TRUE)`;
    } },
  importSPSS: { ds: false, activeDataset: v => v.name,
    fields: [dsEntry('Enter name for data set:  '), check('factors', 'Convert character variables to factors', true),
      check('rownames', 'First column contains row names'), check('lower', 'Convert variable names to lower case')],
    async after(v, ui) {
      v.file = await pickFile(ui, 'Select the SPSS file', { 'SPSS portable files': ['por', 'POR'], 'SPSS save files': ['sav', 'SAV'], 'All Files': ['*'] });
      return Boolean(v.file);
    },
    code: v => `${v.name} <- readSPSS("${v.file}", rownames=${rbool(v.rownames.rownames)}, stringsAsFactors=${rbool(v.factors.factors)}, tolower=${rbool(v.lower.lower)})` },
  // Rcmdr asks the file first and then the name.
  importSAS: { ds: false, activeDataset: v => v.name,
    async after(v, ui) {
      v.file = await pickFile(ui, 'Select the SAS xport file', { 'SAS xport files': ['xpt', 'XPT', 'xport', 'XPORT'], 'All Files': ['*'] });
      if (!v.file) return false;
      const names = await ui.query(`local({ d <- foreign::read.xport(${rs(v.file)}); if (is.data.frame(d)) character() else names(d) })`);
      if (names && names.length > 1) {
        v.which = await ui.pick(ui.t('Datasets in file (pick one)'), names.map(label => ({ label })));
        if (v.which === undefined) return false;
        v.which = v.which.label ?? v.which;
        v.index = names.indexOf(v.which) + 1;
      }
      v.name = await ui.text({ label: ui.t('Enter name for data set:'), def: 'Dataset', validate: s => isSyntactic(s.trim()) ? undefined : ui.t('Enter a valid R name.') });
      return Boolean(v.name);
    },
    // foreign cannot read version 8 transport files; haven can.
    code: v => [`.Datasets <- tryCatch(foreign::read.xport("${v.file}"), error = function(e) as.data.frame(haven::read_xpt("${v.file}")))`,
      v.index ? `${v.name.trim()} <- .Datasets[[${v.index}]]` : `${v.name.trim()} <- .Datasets`,
      `colnames(${v.name.trim()}) <- tolower(colnames(${v.name.trim()}))`, 'remove(.Datasets)'].join('\n') },
  importSASb7dat: { ds: false, activeDataset: v => v.name,
    fields: [dsEntry('Enter name for data set:  '), check('factors', 'Convert character variables to factors', true),
      check('rownames', 'First column contains row names')],
    async after(v, ui) {
      v.file = await pickFile(ui, 'Select the SAS b7dat file', { 'SAS b7dat dataset': ['sas7bdat', 'SAS7BDAT'], 'All Files': ['*'] });
      return Boolean(v.file);
    },
    code: v => `${v.name} <- readSAS("${v.file}", stringsAsFactors=${rbool(v.factors.factors)}, rownames=${rbool(v.rownames.rownames)})` },
  importMinitab: { ds: false, activeDataset: v => v.name,
    fields: [dsEntry()],
    async after(v, ui) {
      v.file = await pickFile(ui, 'Select the Minitab file', { 'Minitab portable files': ['mtp', 'MTP'], 'All Files': ['*'] });
      return Boolean(v.file);
    },
    code: v => `${v.name} <- as.data.frame(foreign::read.mtp("${v.file}"))` },
  importSTATA: { ds: false, activeDataset: v => v.name,
    fields: [dsEntry('Enter name for data set:  '), check('factors', 'Convert character variables to factors', true),
      check('dates', 'Convert dates to R format', true), check('rownames', 'First column contains row names')],
    async after(v, ui) {
      v.file = await pickFile(ui, 'Select the STATA file', { 'STATA datasets': ['dta', 'DTA'], 'All Files': ['*'] });
      return Boolean(v.file);
    },
    code: v => `${v.name} <- readStata("${v.file}", convert.dates=${rbool(v.dates.dates)}, stringsAsFactors=${rbool(v.factors.factors)}, rownames=${rbool(v.rownames.rownames)})` },
  importExcel: { ds: false, activeDataset: v => v.name,
    fields: [dsEntry('Enter name of data set: '), check('header', 'Variable names in first row of spreadsheet', true),
      check('rownames', 'Row names in first column of spreadsheet'), check('factors', 'Convert character data to factors', true),
      { k: 'na', type: 'text', optional: true, def: '<empty cell>', label: 'Missing data indicator:' }],
    async after(v, ui) {
      v.file = await pickFile(ui, 'Select the Excel file', { 'MS Excel file': ['xlsx', 'XLSX', 'xls', 'XLS'], 'All Files': ['*'] });
      if (!v.file) return false;
      const sheets = await ui.query(`readxl::excel_sheets(${rs(v.file)})`);
      v.sheet = sheets?.[0] || '1';
      if (sheets && sheets.length > 1) {
        const picked = await ui.pick(ui.t('Select one table'), sheets.map(label => ({ label })));
        if (picked === undefined) return false;
        v.sheet = picked.label ?? picked;
      }
      return true;
    },
    code: v => `${v.name} <- readXL("${v.file}", rownames=${rbool(v.rownames.rownames)}, header=${rbool(v.header.header)}, ` +
      `na="${v.na.trim() === '<empty cell>' ? '' : v.na}", sheet="${v.sheet}", stringsAsFactors=${rbool(v.factors.factors)})` },

  listDataSetsInPackages: { ds: false, code: () => 'data()' },
  readDataFromPackage: { ds: false,
    async after(v, ui) {
      const packages = await ui.query('sort(.packages())');
      const pkg = packages ? await ui.pick(ui.t('Package (Double-click to select)'), packages.map(label => ({ label }))) :
        await ui.text({ label: ui.t('Package name'), def: 'datasets' });
      if (pkg === undefined) return false;
      const pkgName = pkg.label ?? pkg;
      const items = await ui.query(`sub(" .*$", "", data(package = ${rs(pkgName)})$results[, "Item"])`);
      const item = items?.length ? await ui.pick(ui.t('Data set (Double-click to select)'), items.map(label => ({ label }))) :
        await ui.text({ label: ui.t('Enter name of data set:  ') });
      if (!item) return false;
      Object.assign(v, { pkg: pkgName, item: item.label ?? item });
      return true;
    },
    activeDataset: v => v.item,
    code: v => `data(${v.item}, package="${v.pkg}")` },

  // Data > Active data set > View data: as Rcmdr, variables and a subset; R's viewer shows it.
  viewData: { fields: [check('all', 'Include all variables', true), OR('or'),
      { k: 'vars', type: 'var', kind: 'any', multi: true, min: 0, label: 'Variables (select one or more)' },
      { k: 'expr', type: 'text', optional: true, def: '<all cases>', label: 'Subset expression', sample: 'n1 > 1' }],
    check: v => (!v.all.all && !v.vars.length ? 'No variables were selected.' : undefined),
    code(v, c) {
      const subset = v.expr.trim() && v.expr.trim() !== '<all cases>' ? `, subset=${v.expr.trim()}` : '';
      const select = v.all.all ? '' : `, select=c(${v.vars.join(',')})`;
      return !subset && !select ? `View(${c.ds})` : `View(subset(${c.ds}${subset}${select}), title = ${rs(c.ds)})`;
    } },
  // The toolbar button: show the whole data set right away.
  viewDataSet: { extraIn: 'toolbar', label: { en: 'View data set', es: 'Visualizar conjunto de datos' }, code: (v, c) => `View(${c.ds})` },
  selectActiveDataSet: { ds: false, select: 'dataset' },
  refreshActiveDataSet: { refresh: true },
  helpDataSet: { code: (v, c) => `help("${c.ds}")` },
  variablesDataSet: { code: (v, c) => `names(${c.ds})` },
  // The toolbar button: R's own spreadsheet-style editor in its own window.
  editDataSet: { extraIn: 'toolbar', label: { en: 'Edit data set', es: 'Editar conjunto de datos' }, code: (v, c) => `${c.ds} <- edit(${c.ds})` },
  editDataValue: { extraIn: 'activeMenu', label: { en: 'Edit one value...', es: 'Editar un valor...' },
    fields: [{ k: 'var', type: 'var', kind: 'any', label: 'Variable to edit' }, { k: 'row', type: 'num', int: true, min: 1, def: '1', label: 'Row number' },
      { k: 'value', type: 'text', label: 'New value (NA for missing)', def: 'NA' }],
    code(v, c) {
      const kind = c.kindOf(v.var);
      const value = v.value.trim() === 'NA' ? 'NA' : kind === 'numeric' && /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(v.value.trim()) ? v.value.trim()
        : kind === 'logical' && /^(TRUE|FALSE)$/.test(v.value.trim()) ? v.value.trim() : rs(v.value);
      return `${c.ds}[${v.row}, ${rs(v.var)}] <- ${value}`;
    } },

  setCaseNames: { fields: [{ k: 'var', type: 'var', kind: 'any', label: 'Select variable containing row names' }],
    code: (v, c) => `row.names(${c.ds}) <- as.character(${c.ds}$${v.var})\n${c.ds}$${v.var} <- NULL` },
  subsetDataSet: { activeDataset: (v, c) => v.name.trim() === SAME ? undefined : v.name.trim(),
    fields: [check('all', 'Include all variables', true), OR('or'),
      { k: 'vars', type: 'var', kind: 'any', multi: true, min: 0, label: 'Variables (select one or more)' },
      { k: 'expr', type: 'text', optional: true, label: 'Subset expression', def: '<all cases>' },
      newDataSetName()],
    check: v => (!v.all.all && !v.vars.length ? 'No variables were selected.'
      : v.all.all && (!v.expr.trim() || v.expr.trim() === '<all cases>') ? 'New data set same as active data set.' : undefined),
    code(v, c) {
      const cases = v.expr.trim() && v.expr.trim() !== '<all cases>' ? `, subset=${v.expr.trim()}` : '';
      const select = v.all.all ? '' : `, select=c(${v.vars.join(',')})`;
      return `${targetOf(v, c)} <- subset(${c.ds}${cases}${select})`;
    } },
  sortDataSet: { activeDataset: v => v.name.trim() === SAME ? undefined : v.name.trim(),
    fields: [{ k: 'vars', type: 'var', kind: 'any', multi: true, label: 'Sort Keys (select one or more)' },
      { k: 'direction', type: 'choice', label: 'Sort Direction', choices: [['FALSE', 'Increasing'], ['TRUE', 'Decreasing']] },
      newDataSetName()],
    // With several keys Rcmdr asks their order ("Reorder Sort Keys").
    async after(v, ui) {
      if (v.vars.length < 2) return true;
      const order = [];
      for (const [i, key] of v.vars.entries()) {
        const n = await ui.text({ label: `${ui.t('Order')}: ${key}`, def: String(i + 1),
          validate: s => /^\d+$/.test(s.trim()) && Number(s) >= 1 && Number(s) <= v.vars.length ? undefined : ui.t('Use each number from 1 to {0} exactly once.', v.vars.length) });
        if (n === undefined) return false;
        order.push(Number(n));
      }
      if (new Set(order).size !== order.length) {
        await ui.vscode.window.showWarningMessage(ui.t('Use each number from 1 to {0} exactly once.', v.vars.length));
        return false;
      }
      v.vars = v.vars.map((key, i) => [order[i], key]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
      return true;
    },
    code: (v, c) => `${targetOf(v, c)} <- with(${c.ds}, ${c.ds}[order(${v.vars.join(', ')}, decreasing=${v.direction}), ])` },
  Aggregate: { activeDataset: v => v.name,
    fields: [{ k: 'name', type: 'name', label: 'Name for aggregated data set:  ', def: 'AggregatedData' },
      { k: 'xs', type: 'var', kind: 'any', multi: true, label: 'Variables to aggregate\n(pick one or more)' },
      { k: 'gs', type: 'var', kind: 'factor', multi: true, label: 'Aggregate by\n(pick one or more)' },
      { k: 'fun', type: 'choice', label: 'Statistic', choices: [['mean', 'Mean'], ['sum', 'Sum'], ['other', 'Other (specify)  ']] },
      { k: 'funOther', type: 'text', label: '', prompt: 'Other (specify)  ', def: '', optional: true, sample: 'median', when: v => v.fun === 'other' }],
    check: v => (v.gs.some(g => v.xs.includes(g)) ? 'Variables to aggregate and those to aggregate by must be different.'
      : v.fun === 'other' && !v.funOther.trim() ? 'A value is required.' : undefined),
    code: (v, c) => `${v.name}<- aggregate(${v.xs.length > 1 ? `cbind(${v.xs.join(', ')})` : v.xs[0]} ~ ${v.gs.join(' + ')}, data=${c.ds}, FUN=${v.fun === 'other' ? v.funOther.trim() : v.fun})` },
  SelectRows: { activeDataset: v => v.name.trim() === SAME ? undefined : v.name.trim(),
    fields: [{ k: 'rows', type: 'text', label: 'Indices or names of row(s) to select', def: '' }, newDataSetName()],
    code: (v, c) => `${targetOf(v, c)} <- ${c.ds}[rownames(${c.ds}) %in% ${caseList(v.rows)}, ${c.nvars === 1 ? ', drop = FALSE' : ''}]` },
  RemoveRows: { activeDataset: v => v.name.trim() === SAME ? undefined : v.name.trim(),
    fields: [{ k: 'rows', type: 'text', label: 'Indices or names of row(s) to remove', def: '' }, newDataSetName()],
    code: (v, c) => `${targetOf(v, c)} <- ${c.ds}[!(rownames(${c.ds}) %in% ${caseList(v.rows)}),]` },
  Stack: { activeDataset: v => v.name,
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, min: 2, label: 'Variables (pick two or more)' },
      { k: 'name', type: 'name', label: 'Name for stacked data set:', def: 'StackedData' },
      { k: 'values', type: 'name', label: 'Name for variable:', def: 'variable' },
      { k: 'ind', type: 'name', label: 'Name for factor:', def: 'factor' }],
    code: (v, c) => `${v.name} <- stack(${c.ds}[, ${quoted(v.xs)}])\nnames(${v.name}) <- c("${v.values}", "${v.ind}")` },
  filterNA: { activeDataset: v => v.name.trim() === SAME ? undefined : v.name.trim(),
    fields: [check('all', 'Include all variables', true), OR('or'),
      { k: 'vars', type: 'var', kind: 'any', multi: true, min: 0, label: 'Variables (select one or more)' }, newDataSetName()],
    check: v => (!v.all.all && !v.vars.length ? 'No variables were selected.' : undefined),
    code: (v, c) => v.all.all ? `${targetOf(v, c)} <- na.omit(${c.ds})` : `${targetOf(v, c)} <- na.omit(${c.ds}[,${quoted(v.vars)}])` },
  reshapeLong2Wide: { activeDataset: v => (v.active.active ? v.name : undefined),
    fields: [{ k: 'name', type: 'name', label: 'Name for wide data set: ', def: c => `${c.ds}Wide` },
      check('active', 'Make the wide data set active', true),
      { k: 'id', type: 'var', kind: 'any', label: 'Subject ID variable (pick one)' },
      { k: 'within', type: 'var', kind: 'factor', multi: true, exclude: ['id'], label: 'Within-subjects factors (pick one or more)' },
      { k: 'varying', type: 'var', kind: 'any', multi: true, exclude: ['id', 'within'], label: 'Variables that vary by occasion (pick one or more)' },
      { k: 'ignore', type: 'var', kind: 'any', multi: true, min: 0, exclude: ['id', 'within', 'varying'], label: 'Variables to ignore (pick zero or more)' }],
    check(v) {
      const all = [v.id, ...v.within, ...v.varying, ...v.ignore];
      return all.some((x, i) => all.indexOf(x) !== i) ? 'The following variables appear more than once' : undefined;
    },
    code(v, c) {
      const list = xs => (xs.length > 1 ? `c(${xs.map(x => `"${x}"`).join(', ')})` : `"${xs[0]}"`);
      const ignore = v.ignore.length ? (v.ignore.length > 1 ? `, ignore=${list(v.ignore)}` : `, ignore="${v.ignore[0]}"`) : '';
      return `${v.name} <- reshapeL2W(${c.ds}, within=${list(v.within)}, id="${v.id}", varying=${list(v.varying)}${ignore})`;
    } },
  // The three tabs of Rcmdr's dialog: one repeated-measures factor (8 levels), two (5 x 5) and options.
  reshapeWide2Long: { activeDataset: v => (v.active.active ? v.name : undefined),
    fields: [
      { k: 'tab', type: 'choice', label: '', prompt: 'Reshape Data Set from Wide to Long Format', choices: [['one', 'One Repeated-Measures Factor'], ['two', 'Two Repeated-Measures Factors']] },
      { k: 'wsfactor', type: 'name', label: 'Name for the within-subjects factor: ', def: 'trials', when: v => v.tab === 'one' },
      { k: 'note1', type: 'note', label: 'Specify up to 8 levels (responses) and level names for the within-subjects factor', when: v => v.tab === 'one' },
      ...Array.from({ length: 8 }, (_, i) => [
        { k: `level${i + 1}`, type: 'text', label: '', prompt: `Level-${i + 1}`, def: `Level-${i + 1}`, compact: true, when: v => v.tab === 'one' },
        { k: `rm${i + 1}`, type: 'var', kind: 'numeric', optional: true, compact: true, label: '', prompt: `Level-${i + 1}`, when: v => v.tab === 'one' }]).flat(),
      { k: 'rowfactor', type: 'name', label: 'Name for the within-subjects row factor: ', def: 'RowFactor', when: v => v.tab === 'two' },
      { k: 'colfactor', type: 'name', label: 'Name for the within-subjects column factor: ', def: 'ColumnFactor', when: v => v.tab === 'two' },
      { k: 'note2', type: 'note', label: 'Specify up to 5 levels and level names for each within-subjects factor', when: v => v.tab === 'two' },
      ...Array.from({ length: 5 }, (_, j) => ({ k: `col${j + 1}`, type: 'text', label: '', prompt: `Column-${j + 1}`, def: `Column-${j + 1}`, compact: true, when: v => v.tab === 'two' })),
      ...Array.from({ length: 5 }, (_, i) => [
        { k: `row${i + 1}`, type: 'text', label: '', prompt: `Row-${i + 1}`, def: `Row-${i + 1}`, compact: true, when: v => v.tab === 'two' },
        ...Array.from({ length: 5 }, (_, j) => ({ k: `rm${i + 1}${j + 1}`, type: 'var', kind: 'numeric', optional: true, compact: true, label: '', prompt: `Row-${i + 1} × Column-${j + 1}`, when: v => v.tab === 'two' }))]).flat(),
      { k: 'name', type: 'name', label: 'Name for long data set: ', def: c => `${c.ds}Long` },
      { k: 'response', type: 'name', label: 'Response variable: ', def: 'response' },
      { k: 'id', type: 'name', label: 'Subject ID variable: ', def: 'id' },
      check('active', 'Make the wide data set active', true),
      { k: 'ignore', type: 'var', kind: 'any', multi: true, min: 0, label: 'Variables to ignore (pick zero or more)' }],
    check(v) {
      if (v.tab === 'one') {
        const picked = Array.from({ length: 8 }, (_, i) => v[`rm${i + 1}`]);
        const n = picked.filter(Boolean).length;
        if (n < 2 || picked.slice(0, n).some(x => !x)) return 'You must select at least two responses, in consecutive levels.';
        return undefined;
      }
      const grid = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => Boolean(v[`rm${i + 1}${j + 1}`])));
      const rows = grid.filter(r => r.some(Boolean)).length, cols = Math.max(0, ...grid.map(r => r.lastIndexOf(true) + 1));
      if (rows < 2 || cols < 2 || grid.some((r, i) => r.some((x, j) => x !== (i < rows && j < cols)))) return 'Responses must fill a rectangle of at least two rows and two columns, starting at the top left.';
      return undefined;
    },
    code(v, c) {
      const ignore = v.ignore.length ? (v.ignore.length > 1 ? `, ignore=c(${v.ignore.map(x => `"${x}"`).join(', ')})` : `, ignore="${v.ignore[0]}"`) : '';
      const q = xs => xs.map(x => `"${x}"`).join(', ');
      if (v.tab === 'one') {
        const rms = Array.from({ length: 8 }, (_, i) => v[`rm${i + 1}`]).filter(Boolean);
        const levels = rms.map((_, i) => v[`level${i + 1}`]);
        return `${v.name} <- reshapeW2L(${c.ds}, within="${v.wsfactor}", levels=list(${v.wsfactor}=c(${q(levels)})), varying=list(${v.response}=c(${q(rms)}))${ignore}, id="${v.id}")`;
      }
      const rows = Array.from({ length: 5 }, (_, i) => i).filter(i => v[`rm${i + 1}1`]);
      const cols = Array.from({ length: 5 }, (_, j) => j).filter(j => v[`rm1${j + 1}`]);
      const res = rows.flatMap(i => cols.map(j => v[`rm${i + 1}${j + 1}`]));
      return `${v.name} <- reshapeW2L(${c.ds}, within=c("${v.rowfactor}", "${v.colfactor}"), levels=list(${v.rowfactor}=c(${q(rows.map(i => v[`row${i + 1}`]))}), ` +
        `${v.colfactor}=c(${q(cols.map(j => v[`col${j + 1}`]))})), varying=list(${v.response}=c(${q(res)}))${ignore}, id="${v.id}")`;
    } },
  convertStrings2Factors: { code: (v, c) => `${c.ds} <- strings2factors(${c.ds})` },
  saveDataSet: {
    async after(v, ui) {
      v.file = await pickFile(ui, 'Save the active data set as', { 'R Data Files': ['RData', 'rda', 'Rda', 'RDA'], 'All Files': ['*'] }, 'save', `${ui.ctx.ds}.RData`);
      return Boolean(v.file);
    },
    code: (v, c) => `save("${c.ds}", file="${v.file}")` },
  exportDataSet: {
    fields: [{ k: 'opts', type: 'flags', label: '', items: [['colnames', 'Write variable names', true], ['rownames', 'Write row names', true], ['quotes', 'Quotes around character values', true]] },
      { k: 'na', type: 'text', label: 'Missing values:  ', def: 'NA' },
      { k: 'delimiter', type: 'choice', label: 'Field Separator', choices: [['spaces', 'Spaces'], ['tabs', 'Tabs'], ['commas', 'Commas [,]'], ['semicolons', 'Semicolons [;]'], ['other', 'Other']] },
      { k: 'other', type: 'text', label: 'Specify:', def: '', optional: true, when: v => v.delimiter === 'other' }],
    async after(v, ui) {
      const ext = v.delimiter === 'commas' ? 'csv' : 'txt';
      v.file = await pickFile(ui, 'Export the active data set to', { 'Text Files': ['txt', 'TXT', 'dat', 'DAT', 'csv', 'CSV'], 'All Files': ['*'] }, 'save', `${ui.ctx.ds}.${ext}`);
      return Boolean(v.file);
    },
    code(v, c) {
      const sep = { tabs: '\\t', spaces: ' ', commas: ',', semicolons: ';' }[v.delimiter] ?? v.other.trim();
      // As Rcmdr: with both names, col.names=NA leaves the corner cell empty.
      const col = v.opts.colnames && v.opts.rownames ? 'NA' : rbool(v.opts.colnames);
      return `write.table(${c.ds}, "${v.file}", sep="${sep}", col.names=${col}, row.names=${rbool(v.opts.rownames)}, quote=${rbool(v.opts.quotes)}, na="${v.na}")`;
    } },

  RecodeDialog: {
    fields: [{ k: 'vars', type: 'var', kind: 'any', multi: true, label: 'Variables to recode (pick one or more)' },
      { k: 'name', type: 'text', label: 'New variable name or prefix for multiple recodes: ', def: 'variable' },
      check('factor', 'Make (each) new variable a factor', true),
      { k: 'to', type: 'text', label: 'Old/new values assignment character(s)  ', def: '=', compact: true },
      { k: 'interval', type: 'text', label: 'Recode interval character(s)  ', def: ':', compact: true },
      { k: 'separator', type: 'text', label: 'Recode separator character(s)  ', def: ';', compact: true },
      { k: 'rules', type: 'text', label: 'Enter recode directives', def: '' }],
    check: v => (!v.rules.split(v.separator || ';').join('').trim() ? 'No recode directives specified.'
      : v.rules.includes("'") ? 'Use only double-quotes (" ") in recode directives' : undefined),
    code(v, c) {
      const sep = v.separator;
      // Rcmdr's processRecode(): "1,2 = x" becomes "c(1,2) = x".
      const directives = v.rules.replace(/\n/g, `${sep} `).split(sep).map(r => {
        const parts = r.split('=');
        return /,/.test(parts[0]) ? `c(${parts[0]}) = ${parts[1]}` : parts.join('=');
      }).join(sep).replace(new RegExp(` *${sep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} *$`), '');
      const multiple = v.vars.length > 1;
      const lines = [...v.vars].reverse().map(x => `\n  ${multiple ? v.name.trim() + x : v.name.trim()} <- Recode(${x}, '${directives}', as.factor=${rbool(v.factor.factor)}, ` +
        `to.value="${v.to}", interval="${v.interval}", separator="${sep}")`);
      return `${c.ds} <- within(${c.ds}, {${lines.join('')}\n})`;
    } },
  Compute: {
    fields: [{ k: 'vars', type: 'var', kind: 'any', optional: true, label: 'Current variables (double-click to expression)' },
      { k: 'name', type: 'name', label: 'New variable name', def: 'variable' },
      { k: 'expr', type: 'text', label: 'Expression to compute', def: '' }],
    code: (v, c) => `${c.ds}$${v.name} <- with(${c.ds}, ${v.expr.trim()})` },
  addObsNumbers: { code: (v, c) => `${c.ds}$ObsNumber <- 1:${c.nrows ?? `nrow(${c.ds})`}` },
  standardize: { fields: [{ k: 'vars', type: 'var', kind: 'numeric', multi: true, label: 'Variables (pick one or more)' }],
    code: (v, c) => `${c.ds} <- local({\n  .Z <- scale(${c.ds}[,${quoted(v.vars)}])\n  within(${c.ds}, {` +
      v.vars.map((x, i) => [x, i]).reverse().map(([x, i]) => `\n    Z.${x} <- .Z[,${i + 1}]`).join('') + ' \n  })\n})' },
  numericToFactor: {
    fields: [{ k: 'vars', type: 'var', kind: 'numeric', multi: true, label: 'Variables (pick one or more)' },
      { k: 'levels', type: 'choice', label: 'Factor Levels', choices: [['names', 'Supply level names'], ['numbers', 'Use numbers']] },
      { k: 'name', type: 'text', label: 'New variable name or prefix for multiple variables:  ', def: '<same as variables>' }],
    // "Level Names for ...": one name per value (once for all when they share their values).
    async after(v, ui) {
      v.labels = {};
      if (v.levels !== 'names') return true;
      const valuesOf = {};
      for (const n of v.vars) valuesOf[n] = await ui.query(`as.character(sort(unique(${ui.ctx.ds}$${n})))`) || [];
      const same = v.vars.length === 1 || v.vars.every(n => JSON.stringify(valuesOf[n]) === JSON.stringify(valuesOf[v.vars[0]]));
      for (const n of same ? [v.vars[0]] : v.vars) {
        const names = [];
        for (const value of valuesOf[n]) {
          const text = await ui.text({ label: `${ui.t('Level Names for')} ${same && v.vars.length > 1 ? 'Factors' : n} — ${ui.t('Numeric value')} ${value}: ${ui.t('Level name')}`, def: '',
            validate: s => s.trim() ? undefined : ui.t('A value is required.') });
          if (text === undefined) return false;
          names.push(text.trim());
        }
        for (const m of same ? v.vars : [n]) v.labels[m] = names;
      }
      return true;
    },
    code(v, c) {
      const fname = x => (v.name.trim() === '<same as variables>' ? x : v.vars.length === 1 ? v.name.trim() : v.name.trim() + x);
      return `${c.ds} <- within(${c.ds}, {` + v.vars.map(x => `\n  ${fname(x)} <- ` +
        (v.levels === 'names' ? `factor(${x}, labels=c(${v.labels[x].map(l => `'${l}'`).join(',')}))` : `as.factor(${x})`)).join('') + '\n})';
    } },
  characterToFactor: {
    fields: [{ k: 'vars', type: 'var', kind: 'character', multi: true, label: 'Variables (pick one or more)' },
      { k: 'name', type: 'text', label: 'New variable name or prefix for multiple variables:  ', def: '<same as variables>' }],
    code(v, c) {
      const fname = x => (v.name.trim() === '<same as variables>' ? x : v.vars.length === 1 ? v.name.trim() : v.name.trim() + x);
      return `${c.ds} <- within(${c.ds}, {` + v.vars.map(x => `\n  ${fname(x)} <- as.factor(${x})`).join('') + '\n})';
    } },
  binVariable: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable to bin (pick one)' },
      { k: 'name', type: 'name', label: 'New variable name', def: 'variable' },
      { k: 'bins', type: 'num', int: true, min: 2, max: 20, def: '3', label: 'Number of bins:' },
      { k: 'levels', type: 'choice', label: 'Level Names', choices: [['specify', 'Specify names'], ['numbers', 'Numbers'], ['ranges', 'Ranges']] },
      { k: 'binNames', type: 'text', label: 'Bin Names (comma-separated)', optional: true, when: v => v.levels === 'specify' },
      { k: 'method', type: 'choice', label: 'Binning Method', choices: [['intervals', 'Equal-width bins'], ['proportions', 'Equal-count bins'], ['natural', 'Natural breaks\n(from K-means clustering)']] }],
    // "Bin Names": a name for each bin, 1 to n by default.
    async after(v, ui) {
      if (v.levels !== 'specify') return true;
      const typed = String(v.binNames || '').split(',').map(s => s.trim()).filter(Boolean);
      if (typed.length === Number(v.bins)) {
        v.names = typed;
        return true;
      }
      v.names = [];
      for (let i = 1; i <= Number(v.bins); i++) {
        const text = await ui.text({ label: `${ui.t('Bin Names')} — ${ui.t('Bin')} ${i}: ${ui.t('Name')}`, def: typed[i - 1] || String(i) });
        if (text === undefined) return false;
        v.names.push(text.trim());
      }
      return true;
    },
    code(v, c) {
      const labels = v.levels === 'numbers' ? 'FALSE' : v.levels === 'ranges' ? 'NULL' : `c('${v.names.join("','")}')`;
      return `${c.ds}$${v.name} <- with(${c.ds}, binVariable(${v.x}, bins=${v.bins}, method='${v.method}', labels=${labels}))`;
    } },
  reorderFactor: {
    fields: [{ k: 'f', type: 'var', kind: 'factor', label: 'Factor (pick one)' },
      { k: 'name', type: 'text', label: 'Name for factor', def: '<same as original>' },
      check('ordered', 'Make ordered factor'),
      { k: 'order', type: 'levelorder', of: 'f', label: 'Reorder Levels' }],
    code: (v, c) => `${c.ds}$${v.name.trim() === '<same as original>' ? v.f : v.name.trim()} <- with(${c.ds}, factor(${v.f}, levels=c(${v.order.map(l => `'${l}'`).join(',')})${v.ordered.ordered ? ', ordered=TRUE' : ''}))` },
  dropUnusedFactorLevels: {
    fields: [check('all', 'all factors'), { k: 'or', type: 'note', label: 'OR' },
      { k: 'vars', type: 'var', kind: 'realfactor', multi: true, min: 0, label: 'Factors(s) to drop levels (pick one or more)' }],
    check: v => (!v.all.all && !v.vars.length ? 'No factors selected.' : undefined),
    code: (v, c) => v.all.all ? `${c.ds} <- droplevels(${c.ds})`
      : `${c.ds} <- within(${c.ds}, {` + v.vars.map(x => `\n  ${x} <- droplevels(${x})`).join('') + ' \n})' },
  setContrasts: {
    fields: [{ k: 'f', type: 'var', kind: 'factor', label: 'Factor (pick one)' },
      { k: 'type', type: 'choice', label: 'Contrasts', choices: [['contr.Treatment', 'Treatment (dummy) contrasts'], ['contr.Sum', 'Sum (deviation) contrasts'], ['contr.helmert', 'Helmert contrasts'], ['contr.poly', 'Polynomial contrasts'], ['specify', 'Other (specify)']] },
      { k: 'matrix', type: 'matrix', of: 'f', label: 'Enter Contrast Coefficients', when: v => v.type === 'specify' }],
    code(v, c) {
      if (v.type !== 'specify') return `contrasts(${c.ds}$${v.f}) <- "${v.type}"`;
      const n = v.matrix.levels.length, k = n - 1;
      const byColumn = Array.from({ length: k }, (_, j) => v.matrix.rows.map(r => r[j])).flat();
      return [`.Contrasts <- matrix(c(${byColumn.join(',')}), ${n}, ${k})`,
        `colnames(.Contrasts) <- c(${Array.from({ length: k }, (_, j) => `'.${j + 1}'`).join(', ')})`,
        `contrasts(${c.ds}$${v.f}) <- .Contrasts`].join('\n');
    } },
  renameVariables: {
    fields: [{ k: 'vars', type: 'var', kind: 'any', multi: true, label: 'Variables (pick one or more)' }],
    // "Variable Names": a new name for each one.
    async after(v, ui) {
      v.newnames = [];
      for (const old of v.vars) {
        const text = await ui.text({ label: `${ui.t('Variable Names')} — ${ui.t('Old Name')}: ${old}. ${ui.t('New name')}:`, def: '',
          validate: s => isSyntactic(s.trim()) ? undefined : ui.t('Enter a valid R name.') });
        if (text === undefined) return false;
        v.newnames.push(text.trim());
      }
      return true;
    },
    code(v, c) {
      const all = c.varNames || [];
      const which = v.vars.map(x => all.indexOf(x) + 1);
      return `names(${c.ds})[c(${which.join(',')})] <- c(${v.newnames.map(n => `"${n}"`).join(',')})`;
    } },
  deleteVariable: { fields: [{ k: 'vars', type: 'var', kind: 'any', multi: true, label: 'Variable(s) to delete (pick one or more)' }],
    code: (v, c) => `${c.ds} <- within(${c.ds}, {` + v.vars.map(x => `\n  ${x} <- NULL`).join('') + ' \n})' }
};

  };
  __modules["vendor/rcmdr/catalog/distributions.js"] = function(require, module, exports, __filename, __dirname) {
// The Distributions menu as in Rcmdr, which builds every dialog from one table of distributions
// (title, R function suffix, parameters with their labels and defaults) and a few generic dialogs.
const DISTRIBUTIONS = [
  // menu id prefix, Rcmdr title, R suffix, [parameter, label, default], parameters rounded, discrete
  ['normal', 'Normal', 'norm', [['mean', 'Mean', '0'], ['sd', 'Standard deviation', '1']]],
  ['t', 't', 't', [['df', 'Degrees of freedom', '']]],
  ['chisq', 'ChiSquared', 'chisq', [['df', 'Degrees of freedom', '']]],
  ['F', 'F', 'f', [['df1', 'Numerator degrees of freedom', ''], ['df2', 'Denominator degrees of freedom', '']]],
  ['exponential', 'Exponential', 'exp', [['rate', 'Rate', '1']]],
  ['uniform', 'Uniform', 'unif', [['min', 'Minimum', '0'], ['max', 'Maximum', '1']]],
  ['beta', 'Beta', 'beta', [['shape1', 'Shape 1', ''], ['shape2', 'Shape 2', '']]],
  ['Cauchy', 'Cauchy', 'cauchy', [['location', 'Location', '0'], ['scale', 'Scale', '1']]],
  ['logistic', 'Logistic', 'logis', [['location', 'Location', '0'], ['scale', 'Scale', '1']]],
  ['lognormal', 'Lognormal', 'lnorm', [['meanlog', 'Mean (log scale)', '0'], ['sdlog', 'Standard deviation (log scale)', '1']]],
  ['gamma', 'Gamma', 'gamma', [['shape', 'Shape', ''], ['scale', 'Scale (inverse rate)', '1']]],
  ['Weibull', 'Weibull', 'weibull', [['shape', 'Shape', ''], ['scale', 'Scale', '1']]],
  ['Gumbel', 'Gumbel', 'gumbel', [['location', 'Location', '0'], ['scale', 'Scale', '1']]],
  ['binomial', 'Binomial', 'binom', [['size', 'Binomial trials', ''], ['prob', 'Probability of success', '0.5']], [0], 'Number of Successes'],
  ['Poisson', 'Poisson', 'pois', [['lambda', 'Mean', '1']], [], 'x'],
  ['geom', 'Geometric', 'geom', [['prob', 'Probability of success', '0.5']], [], 'Number of Failures until Success'],
  ['hyper', 'Hypergeometric', 'hyper', [['m', 'm (number of white balls in the urn)', '1'], ['n', 'n (number of black balls in the urn)', '1'],
    ['k', 'k (number of balls drawn from the urn)', '1']], [0, 1, 2], 'Number of White Balls in Sample'],
  ['negbinomial', 'NegativeBinomial', 'nbinom', [['size', 'Target number of successes', '1'], ['prob', 'Probability of success', '0.5']], [0], 'Number of Failures Until Target Successes']
];

const NUMBER = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/;
const paramFields = params => params.map(([k, label, def]) => ({ k, type: 'text', label, def, pattern: NUMBER, error: 'Enter a number.', sample: def || '5' }));
// Parameter values as Rcmdr pastes them: numbers, rounded where the distribution needs whole numbers.
const valuesOf = (v, params, round) => params.map(([k], i) => (round.includes(i) ? Math.round(Number(v[k])) : Number(v[k])));
const args = (v, params, round, lead = '') => params.map(([k], i) => `${lead}${k}=${valuesOf(v, params, round)[i]}`).join(lead ? '' : ', ');
const valuesList = text => text.trim().replace(/,/g, ' ').replace(/ +/g, ',');
const tail = { k: 'tail', type: 'choice', label: '', prompt: 'Tail', choices: [['lower', 'Lower tail'], ['upper', 'Upper tail']] };
// A quantile of the distribution, computed in R (Rcmdr writes the plotting range as numbers).
// (the Gumbel functions live in RcmdrMisc, which the session may not have attached).
const qfun = r => (r === 'gumbel' ? 'RcmdrMisc::qgumbel' : `q${r}`);
const quantile = (ui, r, p, a) => ui.query(`${qfun(r)}(${p}${a})`).then(x => Number(x?.[0]));

function build([prefix, title, r, params, round = [], xlab]) {
  const discrete = Boolean(xlab);
  const out = {};
  out[`${prefix}Quantiles`] = { ds: false,
    fields: [{ k: 'values', type: 'text', label: 'Probabilities', def: '', sample: '.95' }, ...paramFields(params), tail],
    code: v => `q${r}(c(${valuesList(v.values)}), ${args(v, params, round)}, lower.tail=${v.tail === 'lower' ? 'TRUE' : 'FALSE'})` };
  out[`${prefix}Probabilities`] = { ds: false,
    fields: [{ k: 'values', type: 'text', label: 'Variable value(s)', def: '', sample: '1' }, ...paramFields(params), tail],
    code: v => `p${r}(c(${valuesList(v.values)}), ${args(v, params, round)}, lower.tail=${v.tail === 'lower' ? 'TRUE' : 'FALSE'})` };
  if (discrete) {
    out[`${prefix}Mass`] = { ds: false, fields: paramFields(params),
      async after(v, ui) {
        if (r === 'binom') return true;
        v.xmin = await quantile(ui, r, '.0005', args(v, params, round, ', '));
        v.xmax = await quantile(ui, r, '.9995', args(v, params, round, ', '));
        return Number.isFinite(v.xmin) && Number.isFinite(v.xmax);
      },
      code(v) {
        if (r === 'binom') {
          const [size, prob] = valuesOf(v, params, round);
          return `local({\n  .Table <- data.frame(Probability=dbinom(0:${size}, size=${size}, prob=${prob}))\n  rownames(.Table) <- 0:${size} \n  print(.Table)\n})`;
        }
        return `local({\n  .Table <- data.frame(Probability=d${r}(${v.xmin}:${v.xmax}${args(v, params, round, ', ')}))\n  rownames(.Table) <- ${v.xmin}:${v.xmax} \n  print(.Table)\n})`;
      } };
    out[`${prefix}DistributionPlot`] = { ds: false,
      fields: [...paramFields(params), { k: 'fun', type: 'choice', label: '', prompt: 'Plot', choices: [['Probability', 'Plot probability mass function'], ['Cumulative Probability', 'Plot distribution function']] }],
      async after(v, ui) {
        v.min = await quantile(ui, r, '.0005', args(v, params, round, ', '));
        v.max = await quantile(ui, r, '.9995', args(v, params, round, ', '));
        return Number.isFinite(v.min) && Number.isFinite(v.max);
      },
      code(v) {
        const vals = valuesOf(v, params, round);
        const main = r === 'nbinom' ? `Trials=${vals[0]}, Prob=${vals[1]}` : r === 'hyper' ? `m=${vals[0]}, n=${vals[1]}, k=${vals[2]}` : params.map(([, label], i) => `${label}=${vals[i]}`).join(', ');
        return v.fun === 'Probability'
          ? `local({\n  .x <- ${v.min}:${v.max}\n  plotDistr(.x, d${r}(.x${args(v, params, round, ', ')}), xlab="${xlab}", ylab="Probability Mass", main="${title} Distribution: ${main}", discrete=TRUE)\n})`
          : `local({\n  .x <- ${v.min}:${v.max}\n  plotDistr(.x, p${r}(.x${args(v, params, round, ', ')}), xlab="${xlab}",ylab="Cumulative Probability", main="${title} Distribution: ${main}", discrete=TRUE)\n})`;
      } };
  } else {
    out[`${prefix}DistributionPlot`] = { ds: false,
      fields: [...paramFields(params),
        { k: 'fun', type: 'choice', label: '', prompt: 'Plot', choices: [['Density', 'Plot density function'], ['Cumulative Probability', 'Plot distribution function']] },
        { k: 'h', type: 'note', heading: true, label: 'Regions to Fill (specify one or two, or leave blank)', when: v => v.fun === 'Density' },
        { k: 'by', type: 'choice', label: 'Optionally specify regions under the density function by', choices: [['values', 'x-values'], ['quantiles', 'quantiles']], when: v => v.fun === 'Density' },
        { k: 'from1', type: 'text', optional: true, def: '', label: 'Region 1: from ', compact: true, when: v => v.fun === 'Density' },
        { k: 'to1', type: 'text', optional: true, def: '', label: ' to ', compact: true, when: v => v.fun === 'Density' },
        { k: 'col1', type: 'text', def: 'gray', label: ' color ', compact: true, when: v => v.fun === 'Density' },
        { k: 'from2', type: 'text', optional: true, def: '', label: 'Region 2: from ', compact: true, when: v => v.fun === 'Density' },
        { k: 'to2', type: 'text', optional: true, def: '', label: ' to ', compact: true, when: v => v.fun === 'Density' },
        { k: 'col2', type: 'text', def: 'gray', label: ' color ', compact: true, when: v => v.fun === 'Density' },
        { k: 'legend', type: 'choice', label: 'Position of Legend', choices: [['topright', 'Top right'], ['topleft', 'Top left'], ['top', 'Top center']], when: v => v.fun === 'Density' }],
      check(v) {
        if (v.fun !== 'Density' || !v.from1.trim()) return undefined;
        const n = s => NUMBER.test(s || '');
        if (!n(v.from1) || !n(v.to1) || Number(v.to1) <= Number(v.from1)) return 'Region 1: the end must be a number greater than the start.';
        if (v.from2.trim() && (!n(v.from2) || !n(v.to2) || Number(v.to2) <= Number(v.from2))) return 'Region 2: the end must be a number greater than the start.';
        if (v.by === 'quantiles' && [v.from1, v.to1, ...(v.from2.trim() ? [v.from2, v.to2] : [])].some(x => Number(x) < 0 || Number(x) > 1)) return 'Quantiles must be between 0 and 1.';
        return undefined;
      },
      async after(v, ui) {
        const a = args(v, params, round, ', ');
        v.min = (await ui.query(`round(${qfun(r)}(.0005${a}),3)`))?.[0];
        v.max = (await ui.query(`round(${qfun(r)}(.9995${a}),3)`))?.[0];
        // Regions given as quantiles become x-values, as Rcmdr does before writing the command.
        if (v.fun === 'Density' && v.from1.trim() && v.by === 'quantiles') {
          for (const k of ['from1', 'to1', ...(v.from2.trim() ? ['from2', 'to2'] : [])]) v[k] = String(await quantile(ui, r, v[k].trim(), a));
        }
        return v.min !== undefined && v.max !== undefined;
      },
      code(v) {
        const vals = valuesOf(v, params, round);
        const main = r === 'f' ? `Numerator df = ${vals[0]}, Denominator df = ${vals[1]}` : params.map(([, label], i) => `${label}=${vals[i]}`).join(', ');
        const density = v.fun === 'Density';
        const head = `local({\n  .x <- seq(${v.min}, ${v.max}, length.out=1000)  \n  plotDistr(.x, ${density ? 'd' : 'p'}${r}(.x${args(v, params, round, ', ')}), cdf=${density ? 'FALSE' : 'TRUE'}, xlab="x", ylab="${v.fun}", main=paste("${title} Distribution: ${main}")`;
        if (!density || !v.from1.trim()) return `${head})\n})`;
        const regions = `regions=list(c(${v.from1.trim()}, ${v.to1.trim()})${v.from2.trim() ? `, c(${v.from2.trim()}, ${v.to2.trim()})` : ''})`;
        return `${head}, ${regions}, col=c('${v.col1.trim()}', '${v.col2.trim()}'), legend.pos='${v.legend}')\n})`;
      } };
  }
  out[`${prefix}DistributionSamples`] = { ds: false, activeDataset: v => v.name,
    fields: [{ k: 'name', type: 'name', label: 'Enter name for data set:', def: `${title}Samples` }, ...paramFields(params),
      { k: 'nsamples', type: 'num', int: true, min: 1, def: '1', label: 'Number of samples (rows) ' },
      { k: 'nobs', type: 'num', int: true, min: 1, def: '100', label: 'Number of observations (columns) ' },
      { k: 'add', type: 'flags', label: 'Add to Data Set:', items: [['mean', 'Sample means', true], ['sum', 'Sample sums', false], ['sd', 'Sample standard deviations', false]] }],
    code(v) {
      const n = v.name, s = Number(v.nsamples), o = Number(v.nobs);
      const adds = [v.add.mean && `\n  mean <- rowMeans(${n}[,1:${o}])`, v.add.sum && `\n  sum <- rowSums(${n}[,1:${o}])`, v.add.sd && `\n  sd <- apply(${n}[,1:${o}], 1, sd)`].filter(Boolean);
      return [`${n} <- as.data.frame(matrix(r${r}(${s}*${o}${args(v, params, round, ', ')}), ncol=${o}))`,
        s === 1 ? `rownames(${n}) <- "sample"` : `rownames(${n}) <- paste("sample", 1:${s}, sep="")`,
        o === 1 ? `colnames(${n}) <- "obs"` : `colnames(${n}) <- paste("obs", 1:${o}, sep="")`,
        o > 1 && adds.length && `${n} <- within(${n}, {${adds.join('')}\n})`].filter(Boolean).join('\n');
    } };
  return out;
}

const catalog = {
  // Rcmdr's slider starts at a random seed.
  setRandomSeed: { ds: false, fields: [{ k: 'seed', type: 'num', int: true, min: 1, max: 100000, label: '', prompt: 'Set Random Number Generator Seed', def: String(1 + Math.floor(Math.random() * 100000)) }],
    code: v => `set.seed(${v.seed})` }
};
for (const d of DISTRIBUTIONS) Object.assign(catalog, build(d));
module.exports = catalog;

  };
  __modules["vendor/rcmdr/catalog/graphs.js"] = function(require, module, exports, __filename, __dirname) {
// (no helpers needed from rhelpers: the code is written as Rcmdr writes it)

// The Graphs menu, dialog by dialog as in Rcmdr: same fields, labels, defaults and generated code.
const lines = (...parts) => parts.flat().filter(x => x !== false && x !== undefined && x !== null && x !== '').join('\n');
const check = (k, text, on = false, extra = {}) => ({ k, type: 'flags', label: '', items: [[k, text, on]], ...extra });
const choice = (k, label, choices, def, extra = {}) => ({ k, type: 'choice', label, choices, ...(def !== undefined && { def }), ...extra });
const groupsBox = (label = 'Plot by groups', kind = 'factor') => ({ k: 'g', type: 'var', kind, optional: true, label });
const AUTO = '<auto>';
// "Plot Labels": x-axis label, y-axis label and graph title, <auto> leaves R's own.
const labelField = (k, label) => ({ k, type: 'text', optional: true, def: AUTO, label, sample: { xlab: 'Etiqueta x', ylab: 'Etiqueta y', main: 'Título' }[k] });
const plotLabels = (keys = ['xlab', 'ylab', 'main']) => keys.map(k => labelField(k, { xlab: 'x-axis label', ylab: 'y-axis label', main: 'Graph title' }[k]));
const given = text => text !== undefined && text.trim() !== '' && text.trim() !== AUTO;
const labelArg = (v, k) => (given(v[k]) ? `, ${k}="${v[k].trim()}"` : '');
const labelArgs = (v, keys = ['xlab', 'ylab', 'main']) => keys.map(k => labelArg(v, k)).join('');
// Identifying points with the mouse needs a window that takes clicks, so R's own X11 window opens first
// (the VS Code plot viewer cannot report mouse clicks).
const MOUSE = ['mouse', 'Interactively with mouse'];
const withWindow = (v, code) => (v.identify === 'mouse' || v.identify === 'identify' ? `x11(type="cairo")\n${code}` : code);
const identify = choice('identify', 'Identify Points', [['auto', 'Automatically'], MOUSE, ['not', 'Do not identify']]);
const idn = (label = 'Number of points to identify  ', def = '2') => ({ k: 'idn', type: 'num', int: true, min: 0, def, label });
const subsetField = { k: 'subset', type: 'text', optional: true, def: '<all valid cases>', label: 'Subset expression', sample: 'n1 > 0.5' };
const subsetArg = v => (v.subset && v.subset.trim() && v.subset.trim() !== '<all valid cases>' ? `, subset=${v.subset.trim()}` : '');
const levelsVector = text => `c(${text.replace(/,/g, ' ').trim().split(/[ ]+/).join(', ')})`;
const fileFilters = { png: { 'PNG Files': ['png', 'PNG'] }, jpeg: { 'JPEG Files': ['jpg', 'JPG', 'jpeg', 'JPEG'] },
  pdf: { 'PDF Files': ['pdf', 'PDF'] }, postscript: { 'Postscript Files': ['ps', 'PS'] }, eps: { 'Encapsulated Postscript Files': ['eps', 'EPS'] } };
const saveTo = async (ui, type, ext) => ui.file({ mode: 'save', filters: { ...fileFilters[type], 'All Files': ['*'] }, def: `RGraph.${ext}` }, ui.t('Save the graph as'));
const PALETTE = ['#000000', '#DF536B', '#61D04F', '#2297E6', '#28E2E5', '#CD0BBC', '#F5C710', '#9E9E9E'];

module.exports = {
  // Rcmdr shows the eight colours of the palette, each one editable.
  setPalette: { ds: false,
    fields: PALETTE.map((hex, i) => ({ k: `hex${i + 1}`, type: 'text', label: '', prompt: `${i + 1}`, def: hex, compact: true,
      pattern: /^(#[0-9A-Fa-f]{6}|[A-Za-z]+[0-9]*)$/, error: 'Enter a colour, e.g. #DF536B or red' })),
    code: v => `palette(c(${PALETTE.map((_, i) => `"${v[`hex${i + 1}`].trim()}"`).join(', ')}))` },

  indexPlot: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, label: 'Variable (pick one or more)' }, groupsBox('Mark by groups'),
      choice('type', 'Style of plot', [['h', 'Spikes'], ['p', 'Points']]), identify, idn(), ...plotLabels(['ylab', 'main'])],
    code(v, c) {
      const x = v.xs.length === 1 ? `'${v.xs[0]}'` : `c(${v.xs.map(n => `'${n}'`).join(', ')})`;
      const id = v.identify === 'mouse' ? "id.method='identify'" : `id.method='y', id.n=${v.identify === 'not' ? 0 : v.idn}`;
      return withWindow(v, `indexplot(${c.ds}[,${x}, drop=FALSE], type='${v.type}', ${id}${labelArgs(v, ['ylab', 'main'])}${v.g ? `, groups=${c.ds}$${v.g}` : ''})`);
    } },
  DotPlot: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable (pick one)' }, groupsBox(),
      check('bin', 'Bin variable'), { k: 'bins', type: 'text', label: 'Number of bins: ', def: AUTO, compact: true, when: v => v.bin.bin }, ...plotLabels(['xlab'])],
    code(v, c) {
      const breaks = v.bin.bin ? `, breaks=${v.bins.trim() === AUTO ? '"Sturges"' : Number(v.bins)}` : '';
      return `with(${c.ds}, Dotplot(${v.x}${v.g ? `, by=${v.g}` : ''}, bin=${v.bin.bin ? 'TRUE' : 'FALSE'}${breaks}${labelArg(v, 'xlab')}))`;
    } },
  Histogram: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable (pick one)' }, groupsBox(),
      { k: 'bins', type: 'text', label: 'Number of bins: ', def: AUTO, pattern: /^(<auto>|\s*\d+\s*)$/, error: 'Enter a whole number or <auto>' },
      choice('scale', 'Axis Scaling', [['frequency', 'Frequency counts'], ['percent', 'Percentages'], ['density', 'Densities']]), ...plotLabels()],
    code: (v, c) => `with(${c.ds}, Hist(${v.x}${v.g ? `, groups=${v.g}` : ''}, scale="${v.scale}", breaks=${v.bins.trim() === AUTO ? '"Sturges"' : v.bins.trim()}, col=palette()[4]${labelArgs(v)}))` },
  DiscretePlot: {
    fields: [{ k: 'x', type: 'var', kind: 'discrete', label: 'Variable (pick one)' }, groupsBox(),
      choice('scale', 'Axis Scaling', [['frequency', 'Frequency counts'], ['percent', 'Percentages']]), ...plotLabels()],
    code: (v, c) => `with(${c.ds}, discretePlot(${v.x}${v.g ? `, by=${v.g}` : ''}, scale="${v.scale}"${labelArgs(v)}))` },
  DensityPlot: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable (pick one)' }, groupsBox(),
      choice('kernel', '', [['gaussian', 'Gaussian'], ['epanechnikov', 'Epanechnikov'], ['biweight', 'Tukey biweight']], undefined, { prompt: 'Kernel Function' }),
      choice('method', 'Method', [['adaptive', 'adaptive kernel'], ['kernel', 'kernel']]),
      { k: 'bw', type: 'text', label: 'Bandwidth', def: AUTO, pattern: /^(<auto>|\s*\d*\.?\d+\s*)$/, error: 'Bandwidth must be <auto> or a positive number' },
      { k: 'adjust', type: 'num', min: 0.1, max: 10, def: '1', label: 'Multiply bandwidth by' },
      { k: 'from', type: 'text', label: 'From', def: AUTO, compact: true }, { k: 'to', type: 'text', label: 'To', def: AUTO, compact: true },
      ...plotLabels(['xlab', 'ylab'])],
    code(v, c) {
      const bw = v.bw.trim() === AUTO ? (v.method === 'adaptive' ? 'bw.SJ' : '"SJ"') : v.bw.trim();
      const kernel = v.method === 'adaptive' ? { gaussian: 'dnorm', epanechnikov: 'depan', biweight: 'dbiwt' }[v.kernel] : `"${v.kernel}"`;
      // As Rcmdr: "To" is used only when "From" is given.
      const range = v.from.trim() === AUTO ? '' : `, from=${v.from.trim()}, to=${v.to.trim()}`;
      return `densityPlot(${v.g ? `${v.x}~${v.g}` : `~ ${v.x}`}, data=${c.ds}, bw=${bw}, adjust=${v.adjust}, kernel=${kernel}, method="${v.method}"${range}${labelArgs(v, ['xlab', 'ylab'])})`;
    } },
  stemAndLeaf: { pkgs: ['aplpack'],
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable (pick one)' }, groupsBox('Plot back-to-back by', 'twolevel'),
      check('auto', 'Automatic', true, { prompt: 'Leafs Digit:  ' }),
      { k: 'unit', type: 'num', int: true, min: -6, max: 6, def: '0', label: 'Leafs Digit:  ', when: v => !v.auto.auto },
      choice('m', 'Parts Per Stem', [['auto', 'Automatic'], ['1', '   1'], ['2', '   2'], ['5', '   5']]),
      choice('style', 'Style of Divided Stems', [['Tukey', 'Tukey'], ['bare', 'Repeated stem digits']]),
      { k: 'opts', type: 'flags', label: 'Other Options', items: [['trim', 'Trim outliers', true], ['depths', 'Show depths', true], ['reverse', 'Reverse negative leaves', true]] }],
    code(v, c) {
      const opts = `${v.style === 'Tukey' ? '' : ', style="bare"'}${v.auto.auto ? '' : `, unit=${10 ** Number(v.unit)}`}${v.m === 'auto' ? '' : `, m=${v.m}`}` +
        `${v.opts.trim ? '' : ', trim.outliers=FALSE'}${v.opts.depths ? '' : ', depths=FALSE'}${v.opts.reverse ? '' : ', reverse.negative.leaves=FALSE'}, na.rm=TRUE`;
      if (!v.g) return `library(aplpack)\nwith(${c.ds}, stem.leaf(${v.x}${opts}))`;
      return `library(aplpack)\nwith(${c.ds}, stem.leaf.backback(${v.x}[${v.g} == "${v.levels[0]}"], ${v.x}[${v.g} == "${v.levels[1]}"]${opts}))`;
    },
    async after(v, ui) { v.levels = v.g ? await ui.query(`levels(as.factor(${ui.ctx.ds}$${v.g}))`) || [] : []; return true; } },
  boxPlot: {
    fields: [{ k: 'ys', type: 'var', kind: 'numeric', multi: true, label: 'Variable (pick one or more)' }, groupsBox(),
      choice('identify', 'Identify Outliers', [['y', 'Automatically'], ['identify', 'Interactively with mouse'], ['none', 'No']]), ...plotLabels()],
    check: v => (v.g && v.ys.length > 1 ? 'You cannot plot by groups with more than one variable selected' : undefined),
    code: (v, c) => withWindow(v, v.g ? `Boxplot(${v.ys[0]} ~ ${v.g}, data=${c.ds}, id=list(method="${v.identify}"), col=palette()[2:8]${labelArgs(v)})`
      : `Boxplot( ~ ${v.ys.join(' + ')}, data=${c.ds}, id=list(method="${v.identify}"), col=palette()[4]${labelArgs(v, ['ylab', 'main'])})`) },
  QQPlot: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable (pick one)' }, groupsBox(),
      choice('dist', 'Distribution', [['norm', 'Normal'], ['t', 't'], ['chisq', 'Chi-square'], ['f', 'F'], ['other', 'Other']]),
      { k: 'df', type: 'text', label: 'df = ', def: '', compact: true, when: v => v.dist === 't' },
      { k: 'chisqdf', type: 'text', label: 'df = ', def: '', compact: true, when: v => v.dist === 'chisq' },
      { k: 'fdf1', type: 'text', label: 'Numerator df = ', def: '', compact: true, when: v => v.dist === 'f' },
      { k: 'fdf2', type: 'text', label: 'Denominator df = ', def: '', compact: true, when: v => v.dist === 'f' },
      { k: 'othername', type: 'text', label: 'Specify: ', def: '', compact: true, when: v => v.dist === 'other' },
      { k: 'otherparam', type: 'text', label: 'Parameters: ', def: '', when: v => v.dist === 'other' },
      identify, idn(), ...plotLabels()],
    check(v) {
      const num = s => /^\s*\d*\.?\d+\s*$/.test(s || '');
      if (v.dist === 't' && !num(v.df)) return 'You must specify the degrees of freedom.';
      if (v.dist === 'chisq' && !num(v.chisqdf)) return 'You must specify the degrees of freedom.';
      if (v.dist === 'f' && (!num(v.fdf1) || !num(v.fdf2))) return 'You must specify the degrees of freedom.';
      if (v.dist === 'other' && (!v.othername.trim() || !v.otherparam.trim())) return 'You must specify the distribution name and parameters.';
      return undefined;
    },
    code(v, c) {
      const args = v.dist === 'norm' ? 'dist="norm"' : v.dist === 't' ? `dist="t", df=${v.df}` : v.dist === 'chisq' ? `dist="chisq", df=${v.chisqdf}`
        : v.dist === 'f' ? `dist="f", df1=${v.fdf1}, df2=${v.fdf2}` : `dist="${v.othername.trim()}", ${v.otherparam.trim()}`;
      const id = v.identify === 'mouse' ? 'method="identify"' : `method="y", n=${v.identify === 'not' ? 0 : v.idn}`;
      return withWindow(v, `with(${c.ds}, qqPlot(${v.x}, ${args}, id=list(${id}, labels=rownames(${c.ds}))${labelArgs(v)}${v.g ? `, groups=${v.g}` : ''}))`);
    } },
  Symbox: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable (pick one)' },
      choice('family', 'Transformation Family', [['bcPower', 'Box-Cox'], ['bcnPower', 'Box-Cox with negatives'], ['yjPower', 'Yeo-Johnson']]),
      { k: 'start', type: 'text', optional: true, def: '', label: 'Start (optional)', pattern: /^\s*-?\d*\.?\d+\s*$/, error: 'Enter a number or leave blank.' },
      { k: 'powers', type: 'text', label: 'Powers', def: '-1, -0.5, 0, 0.5, 1' }],
    code(v, c) {
      const powers = `c(${v.powers.replace(/ /g, ',').replace(/,+/g, ',')})`;
      return `symbox(~ ${v.x}, data=${c.ds}, trans=${v.family}, powers=${powers}${v.start.trim() ? `, start=${v.start.trim()}` : ''})`;
    } },

  scatterPlot: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'x-variable (pick one)' }, { k: 'y', type: 'var', kind: 'numeric', exclude: ['x'], label: 'y-variable (pick one)' },
      groupsBox(), check('byGroup', 'Plot lines by group', true, { when: v => Boolean(v.g) }), subsetField,
      { k: 'opts', type: 'flags', label: 'Plot Options', items: [['jitterX', 'Jitter x-variable', false], ['jitterY', 'Jitter y-variable', false], ['logX', 'Log x-axis', false],
        ['logY', 'Log y-axis', false], ['boxplots', 'Marginal boxplots', false], ['lsLine', 'Least-squares line', false], ['smoothLine', 'Smooth line', false], ['spread', 'Show spread', false]] },
      { k: 'span', type: 'num', int: true, min: 5, max: 100, def: '50', label: 'Span for smooth' },
      check('ellipse', 'Plot concentration ellipse(s)'), { k: 'levels', type: 'text', label: 'Concentration levels: ', def: '.5, .9' },
      choice('identify', 'Identify Points', [['auto', 'Automatically'], MOUSE, ['not', 'Do not identify']], 'not'), idn(),
      ...plotLabels(), { k: 'pch', type: 'text', label: 'Plotting characters', def: AUTO },
      { k: 'cex', type: 'num', min: 0.5, max: 2.5, def: '1', label: 'Point size' }, { k: 'cexAxis', type: 'num', min: 0.5, max: 2.5, def: '1', label: 'Axis text size' },
      { k: 'cexLab', type: 'num', min: 0.5, max: 2.5, def: '1', label: 'Axis-labels text size' },
      choice('legend', 'Legend Position', [['above', 'Above plot'], ['topleft', 'Top left'], ['topright', 'Top right'], ['bottomleft', 'Bottom left'], ['bottomright', 'Bottom right']], undefined, { when: v => Boolean(v.g) })],
    code(v, c) {
      const o = v.opts;
      const jitter = o.jitterX && o.jitterY ? ', jitter=list(x=1, y=1)' : o.jitterX ? ', jitter=list(x=1)' : o.jitterY ? ', jitter=list(y=1)' : '';
      const log = `${o.logX ? 'x' : ''}${o.logY ? 'y' : ''}`;
      const smooth = o.smoothLine ? `, smooth=list(span=${Number(v.span) / 100}, spread=${o.spread ? 'TRUE' : 'FALSE'})` : ', smooth=FALSE';
      const id = v.identify === 'auto' ? `, id=list(method='mahal', n=${v.idn})` : v.identify === 'mouse' ? ", id=list(method='identify')" : '';
      const ellipse = v.ellipse.ellipse ? `, ellipse=list(levels=${levelsVector(v.levels)})` : '';
      const cex = ['cex', 'cexAxis', 'cexLab'].map((k, i) => (Number(v[k]) === 1 ? '' : `, ${['cex', 'cex.axis', 'cex.lab'][i]}=${v[k]}`)).join('');
      const pch = v.pch.trim() === AUTO ? '' : `, pch=c(${v.pch.replace(/ /g, ',')})`;
      const groups = v.g ? `, by.groups=${v.byGroup.byGroup ? 'TRUE' : 'FALSE'}${v.legend !== 'above' ? `, legend=list(coords="${v.legend}")` : ''}` : '';
      return withWindow(v, `scatterplot(${v.y}~${v.x}${v.g ? ` | ${v.g}` : ''}${log ? `, log="${log}"` : ''}, regLine=${o.lsLine ? 'TRUE' : 'FALSE'}${smooth}${id}, boxplots=${o.boxplots ? "'xy'" : 'FALSE'}` +
        `${ellipse}${jitter}${labelArgs(v)}${cex}${pch}${groups}, data=${c.ds}${subsetArg(v)})`);
    } },
  scatterPlotMatrix: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, min: 3, label: 'Select variables (three or more)' },
      groupsBox(), check('byGroup', 'Plot lines by group', true, { when: v => Boolean(v.g) }), subsetField,
      { k: 'opts', type: 'flags', label: 'Other Options', items: [['lsLine', 'Least-squares lines', false], ['smoothLine', 'Smooth lines', false], ['spread', 'Show spread', false]] },
      { k: 'span', type: 'num', int: true, min: 5, max: 100, def: '50', label: 'Span for smooth' },
      check('ellipse', 'Plot concentration ellipse(s)'), { k: 'levels', type: 'text', label: 'Concentration levels: ', def: '.5, .9' },
      idn('Number of points to identify  \nin each panel and group ', '0'),
      choice('diag', 'On Diagonal', [['density', 'Density plots'], ['histogram', 'Histograms'], ['boxplot', 'Boxplots'], ['oned', 'One-dimensional scatterplots'], ['qqplot', 'Normal QQ plots'], ['none', 'Nothing (empty)']]),
      ...plotLabels(['main'])],
    code(v, c) {
      const o = v.opts;
      const smooth = o.smoothLine ? `, smooth=list(span=${Number(v.span) / 100}, spread=${o.spread ? 'TRUE' : 'FALSE'})` : ', smooth=FALSE';
      const ellipse = v.ellipse.ellipse ? `, ellipse=list(levels=${levelsVector(v.levels)})` : '';
      const id = Number(v.idn) !== 0 ? `, id=list(method="mahal", n=${v.idn})` : '';
      return `scatterplotMatrix(~${v.xs.join('+')}${v.g ? ` | ${v.g}, \n                       ` : ', '}regLine=${o.lsLine ? 'TRUE' : 'FALSE'}${smooth}${ellipse}${id}, ` +
        `diagonal=list(method="${v.diag}")${v.g ? `, by.groups=${v.byGroup.byGroup ? 'TRUE' : 'FALSE'}` : ''}, data=${c.ds}${subsetArg(v)}${labelArg(v, 'main')})`;
    } },
  linePlot: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'x variable (pick one)' }, { k: 'ys', type: 'var', kind: 'numeric', multi: true, exclude: ['x'], label: 'y variables (pick one or more)' }],
    code: (v, c) => `with(${c.ds}, lineplot(${v.x}, ${v.ys.join(', ')}))` },
  Xyplot: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, label: 'Explanatory variables (pick one or more)' },
      { k: 'ys', type: 'var', kind: 'numeric', multi: true, exclude: ['xs'], label: 'Response variables (pick one or more)' },
      { k: 'cond', type: 'var', kind: 'factor', multi: true, min: 0, label: "Conditions '|' (pick zero or more)" },
      { k: 'grp', type: 'var', kind: 'factor', multi: true, min: 0, exclude: ['cond'], label: "Groups 'groups=' (pick zero or more)" },
      { k: 'opts', type: 'flags', label: 'Other Options', items: [['auto.key', 'Automatically draw key', true], ['outer', 'Different panels for different y ~ x combinations', false]] },
      { k: 'type', type: 'flags', label: 'Plot Type (one or both)', items: [['points', 'Points', true], ['lines', 'Lines', false]] },
      choice('xrel', 'X-Axis Scales in Different Panels', [['same', 'Identical'], ['free', 'Free'], ['sliced', 'Same range']]),
      choice('yrel', 'Y-Axis Scales in Different Panels', [['same', 'Identical'], ['free', 'Free'], ['sliced', 'Same range']]),
      { k: 'cols', type: 'text', optional: true, def: '', label: 'number of columns:', compact: true, pattern: /^\s*\d*\s*$/, error: 'Enter a whole number or leave blank.' },
      { k: 'rows', type: 'text', optional: true, def: '', label: 'number of rows:', compact: true, pattern: /^\s*\d*\s*$/, error: 'Enter a whole number or leave blank.' },
      ...plotLabels()],
    check: v => (!v.type.points && !v.type.lines ? 'Choose at least one of points or lines.' : undefined),
    async after(v, ui) {
      v.condLevels = 1;
      for (const g of v.cond) v.condLevels *= Number((await ui.query(`nlevels(as.factor(${ui.ctx.ds}$${g}))`))?.[0] || 1);
      return true;
    },
    code(v, c) {
      const layout = v.cols.trim() && v.rows.trim() ? `c(${Number(v.cols)}, ${Number(v.rows)})` : '';
      const outer = v.opts.outer;
      let conditions = '';
      if (!v.cond.length) conditions = outer ? (layout ? `, layout=${layout}` : `, layout=c( ${v.xs.length} , ${v.ys.length} )`) : layout ? `, layout=${layout}` : '';
      else if (outer) {
        const n = v.condLevels * v.xs.length - 1;
        const between = Array.from({ length: n }, (_, i) => ((i + 1) % v.condLevels === 0 ? 1 : 0)).join(',');
        conditions = layout ? `, layout=${layout}` : `, layout=c( ${v.condLevels} * ${v.xs.length} , ${v.ys.length} ), between=list(x=c(${between}), y=1)`;
      } else if (layout) conditions = `, layout=${layout}`;
      const groups = !v.grp.length ? '' : v.grp.length === 1 ? `, groups=${v.grp[0]}` : `, groups=interaction(${v.grp.join(',')})`;
      const type = [v.type.points && '"p"', v.type.lines && '"l"'].filter(Boolean);
      return lines('library(lattice)', `xyplot(${v.ys.join(' + ')} ~ ${v.xs.join(' + ')}${v.cond.length ? ` | ${v.cond.join(' + ')}` : ''}${outer ? ', outer=TRUE' : ''}${conditions}${groups}` +
        `, type=${type.length > 1 ? `c(${type.join(', ')})` : type[0]}, pch=16${v.opts['auto.key'] ? ', auto.key=list(border=TRUE), par.settings=simpleTheme(pch=16)' : ''}` +
        `, scales=list(x=list(relation='${v.xrel}'), y=list(relation='${v.yrel}')), data=${c.ds}${labelArgs(v)})`);
    } },
  PlotMeans: {
    fields: [{ k: 'gs', type: 'var', kind: 'factor', multi: true, max: 2, label: 'Factors (pick one or two)' },
      { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' },
      choice('err', 'Error Bars', [['se', 'Standard errors'], ['sd', 'Standard deviations'], ['conf.int', 'Confidence intervals'], ['none', 'No error bars']]),
      { k: 'level', type: 'num', min: 0.0001, max: 0.9999, def: '0.95', label: '   Level of confidence:', when: v => v.err === 'conf.int' },
      check('connect', 'Connect profiles of means', true),
      choice('legend', 'Position of Legend', [['farright', 'To right of graph'], ['topleft', 'Top left'], ['top', 'Top center'], ['topright', 'Top right']]),
      ...plotLabels()],
    async after(v, ui) {
      if (v.gs.length === 2) {
        const n = await ui.query(`c(nlevels(as.factor(${ui.ctx.ds}$${v.gs[0]})), nlevels(as.factor(${ui.ctx.ds}$${v.gs[1]})))`);
        // As Rcmdr: the factor with more levels goes on the horizontal axis.
        if (n && Number(n[0]) < Number(n[1])) v.gs = [v.gs[1], v.gs[0]];
      }
      return true;
    },
    code(v, c) {
      const level = v.err === 'conf.int' ? `, level=${v.level}` : '';
      const common = `error.bars="${v.err}"${level}${labelArgs(v)}, connect=${v.connect.connect ? 'TRUE' : 'FALSE'}`;
      return v.gs.length === 1 ? `with(${c.ds}, plotMeans(${v.y}, ${v.gs[0]}, ${common}))`
        : `with(${c.ds}, plotMeans(${v.y}, ${v.gs[0]}, ${v.gs[1]}, ${common}, legend.pos="${v.legend}"))`;
    } },
  stripChart: {
    fields: [{ k: 'gs', type: 'var', kind: 'factor', multi: true, min: 0, label: 'Factors (pick zero or more)' },
      { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' },
      choice('method', '', [['stack', 'Stack'], ['jitter', 'Jitter']], undefined, { prompt: 'Duplicate Values' }), ...plotLabels()],
    code(v, c) {
      const method = `, method="${v.method}"`;
      if (!v.gs.length) return `stripchart(${c.ds}$${v.y}${method}, xlab="${given(v.xlab) ? v.xlab.trim() : v.y}"${labelArg(v, 'ylab')}${labelArg(v, 'main')})`;
      return `stripchart(${v.y} ~ ${v.gs.join('*')}, vertical=TRUE${method}${labelArg(v, 'xlab')}, ylab="${given(v.ylab) ? v.ylab.trim() : v.y}"${labelArg(v, 'main')}, data=${c.ds})`;
    } },

  barGraph: {
    fields: [{ k: 'f', type: 'var', kind: 'factor', label: 'Variable (pick one)' }, groupsBox(),
      choice('scale', 'Axis Scaling', [['frequency', 'Frequency counts'], ['percent', 'Percentages']]),
      choice('style', 'Style of Group Bars', [['divided', 'Divided (stacked)'], ['parallel', 'Side-by-side (parallel)']], undefined, { when: v => Boolean(v.g) }),
      choice('conditional', 'Percentages for Group Bars', [['conditional', 'Conditional'], ['total', 'Total']], undefined, { when: v => Boolean(v.g) }),
      choice('colors', 'Color Selection', [['default', 'Default'], ['palette', 'From color palette']]),
      choice('legend', 'Position of Legend', [['above', 'Above plot'], ['topright', 'Right'], ['top', 'Center'], ['topleft', 'Left']], undefined, { when: v => Boolean(v.g) }),
      check('showcounts', 'Show counts or percentages in bars', true), ...plotLabels()],
    async after(v, ui) { v.nlevels = v.g ? Number((await ui.query(`nlevels(as.factor(${ui.ctx.ds}$${v.g}))`))?.[0] || 2) : 0; return true; },
    code(v, c) {
      const xlab = `, xlab="${given(v.xlab) ? v.xlab.trim() : v.f}"`;
      const ylab = `, ylab="${given(v.ylab) ? v.ylab.trim() : v.scale === 'frequency' ? 'Frequency' : 'Percent'}"`;
      const scale = v.scale === 'frequency' ? '' : ', scale="percent"';
      const counts = v.showcounts.showcounts ? ', label.bars=TRUE' : ', label.bars=FALSE';
      if (!v.g) return `with(${c.ds}, Barplot(${v.f}${xlab}${ylab}${labelArg(v, 'main')}${v.colors === 'default' ? ', col=palette()[4]' : ', col=palette()[2]'}${scale}${counts}))`;
      return `with(${c.ds}, Barplot(${v.f}, by=${v.g}, style="${v.style}", legend.pos="${v.legend}"${xlab}${ylab}${labelArg(v, 'main')}` +
        `${`, col=palette()[2:${v.nlevels + 1}]`}${scale}${v.conditional === 'conditional' ? '' : ', conditional=FALSE'}${counts}))`;
    } },
  pieChart: {
    fields: [{ k: 'f', type: 'var', kind: 'factor', label: 'Variable (pick one)' },
      choice('colors', 'Color Selection', [['default', 'Default'], ['palette', 'From color palette']]),
      choice('scale', 'Include in Segment Labels', [['percent', 'Percentages'], ['frequency', 'Frequency counts'], ['none', 'Neither']]), ...plotLabels()],
    async after(v, ui) { v.nlevels = Number((await ui.query(`nlevels(as.factor(${ui.ctx.ds}$${v.f}))`))?.[0] || 2); return true; },
    code: (v, c) => `with(${c.ds}, piechart(${v.f}, xlab="${given(v.xlab) ? v.xlab.trim() : ''}", ylab="${given(v.ylab) ? v.ylab.trim() : ''}", main="${given(v.main) ? v.main.trim() : v.f}"` +
      `${v.colors === 'default' ? `, col=colorspace::rainbow_hcl(${v.nlevels})` : `, col=palette()[2:${v.nlevels + 1}]`}, scale="${v.scale}"))` },

  // The rgl window is R's own. Identify3D (Identify observations with mouse) reuses the variables of the last Scatter3D.
  Scatter3D: { pkgs: ['rgl'],
    remember: (v, c, commander) => {
      commander.identify3d = `Identify3d(${c.ds}$${v.xs[0]}, ${c.ds}$${v.y}, ${c.ds}$${v.xs[1]}${v.g ? `, groups=${c.ds}$${v.g}` : ''}, axis.scales=${v.show.scales ? 'TRUE' : 'FALSE'}, labels=row.names(${c.ds}))`;
    },
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, min: 2, max: 2, label: 'Explanatory variables (pick two)' },
      { k: 'y', type: 'var', kind: 'numeric', exclude: ['xs'], label: 'Response variable (pick one)' },
      groupsBox(), check('parallel', 'Parallel regression surfaces', false, { when: v => Boolean(v.g) }),
      { k: 'show', type: 'flags', label: '', items: [['scales', 'Show axis scales', true], ['grid', 'Show surface grid lines', true], ['squares', 'Show squared residuals', false]] },
      { k: 'surfaces', type: 'flags', label: 'Surfaces to Fit', items: [['linear', 'Linear least-squares', false], ['quadratic', 'Quadratic least-squares', false],
        ['robust', 'Robust linear regression', false], ['smooth', 'Smooth regression', false], ['additive', 'Additive regression', false]] },
      { k: 'dfSmooth', type: 'text', label: 'df = ', def: AUTO, compact: true, when: v => v.surfaces.smooth },
      { k: 'dfAdd', type: 'text', label: 'df(each term) = ', def: AUTO, compact: true, when: v => v.surfaces.additive },
      check('ellipsoid', 'Plot 50% concentration ellipsoid'),
      choice('bg', 'Background Color', [['black', 'Black'], ['white', 'White']], 'white'),
      choice('identify', 'Identify Points', [['auto', 'Automatically'], MOUSE, ['not', 'Do not identify']], 'not'),
      { k: 'mouseNote', type: 'note', label: 'Drag the right mouse button to identify points,\nclick the right button to exit.', when: v => v.identify === 'mouse' }, idn(),
      { k: 'rotations', type: 'num', int: true, min: 0, def: '0', label: 'Number of automatic rotations  ' }],
    code(v, c) {
      const surfaces = ['linear', 'quadratic', 'robust', 'smooth', 'additive'].filter(s => v.surfaces[s]).map(s => `"${s}"`);
      const fit = !surfaces.length ? ', surface=FALSE' : surfaces.length === 1 ? `, fit=${surfaces[0]}` : `, fit=c(${surfaces.join(',')})`;
      const dfs = `${v.surfaces.smooth && v.dfSmooth.trim() !== AUTO ? `, df.smooth=${Number(v.dfSmooth)}` : ''}${v.surfaces.additive && v.dfAdd.trim() !== AUTO ? `, df.additive=${Number(v.dfAdd)}` : ''}`;
      const id = v.identify === 'auto' ? `, id=list(method='mahal', n =${v.idn})` : v.identify === 'mouse' ? ", id=list(method='identify')" : '';
      return 'library(rgl)\n' + `scatter3d(${v.y}~${v.xs[0]}+${v.xs[1]}${v.g ? `|${v.g}` : ''}, data=${c.ds}${fit}${v.show.squares ? ', residuals="squares"' : ', residuals=TRUE'}${dfs}` +
        `${v.g ? `, parallel=${v.parallel.parallel ? 'TRUE' : 'FALSE'}` : ''}, bg="${v.bg}", axis.scales=${v.show.scales ? 'TRUE' : 'FALSE'}, grid=${v.show.grid ? 'TRUE' : 'FALSE'}` +
        `, ellipsoid=${v.ellipsoid.ellipsoid ? 'TRUE' : 'FALSE'}${id}${v.rotations !== '0' ? `, revolutions = ${v.rotations}` : ''})`;
    } },
  saveBitmap: { ds: false,
    fields: [choice('type', 'Graphics File Type', [['png', 'PNG'], ['jpeg', 'JPEG']]), choice('units', 'Units', [['in', 'inches'], ['cm', 'cm'], ['px', 'pixels']]),
      { k: 'width', type: 'num', min: 0.1, def: '7', label: 'Width' }, { k: 'height', type: 'num', min: 0.1, def: '7', label: 'Height' },
      { k: 'res', type: 'num', int: true, min: 20, def: '72', label: 'Resolution', when: v => v.units !== 'px' },
      { k: 'pointsize', type: 'num', int: true, min: 6, max: 16, def: '12', label: 'Text size (points)' }],
    async after(v, ui) { v.file = await saveTo(ui, v.type, v.type === 'png' ? 'png' : 'jpg'); return Boolean(v.file); },
    // Rcmdr uses dev.print(), which needs a screen device; dev.copy() also works from VS Code's plot viewer.
    code: v => `dev.copy(${v.type}, filename="${v.file}", width=${v.width}, height=${v.height}, pointsize=${v.pointsize}, units="${v.units}"${v.units === 'px' ? '' : `, res=${v.units === 'cm' ? Math.round(Number(v.res) / 2.54) : v.res}`})\ninvisible(dev.off())` },
  savePDF: { ds: false,
    fields: [choice('type', 'Graphics File Type', [['pdf', 'PDF'], ['postscript', 'Postscript'], ['eps', 'Encapsulated Postscript']]),
      choice('units', 'Units', [['in', 'inches'], ['cm', 'cm']]),
      { k: 'width', type: 'num', min: 0.1, def: '7', label: 'Width' }, { k: 'height', type: 'num', min: 0.1, def: '7', label: 'Height' },
      { k: 'pointsize', type: 'num', int: true, min: 6, max: 16, def: '12', label: 'Text size (points)' }],
    async after(v, ui) { v.file = await saveTo(ui, v.type, { pdf: 'pdf', postscript: 'ps', eps: 'eps' }[v.type]); return Boolean(v.file); },
    code(v) {
      const size = x => (v.units === 'cm' ? Math.round((Number(x) / 2.54) * 10) / 10 : x);
      // As in saveBitmap, dev.copy() instead of dev.print()/dev.copy2eps(), which need a screen device.
      return (v.type === 'eps' ? `dev.copy(postscript, file="${v.file}", width=${size(v.width)}, height=${size(v.height)}, pointsize=${v.pointsize}, onefile=FALSE, horizontal=FALSE, paper="special")`
        : `dev.copy(${v.type}, file="${v.file}", width=${size(v.width)}, height=${size(v.height)}, pointsize=${v.pointsize})`) + '\ninvisible(dev.off())';
    } },
  Identify3D: { ds: false, pkgs: ['rgl', 'car'],
    emptyMessage: 'There is no current RGL graphics device. Draw a 3D scatterplot first.',
    code: (v, c) => (c.identify3d ? `library(rgl)\n${c.identify3d}` : '') },
  saveRglGraph: { ds: false, pkgs: ['rgl'],
    async after(v, ui) { v.file = await ui.file({ mode: 'save', filters: { 'PNG Files': ['png'] }, def: 'RGLGraph.png' }, ui.t('Save the graph as')); return Boolean(v.file); },
    code: v => `library(rgl)\nrgl.snapshot("${v.file}")` }
};


  };
  __modules["vendor/rcmdr/catalog/index.js"] = function(require, module, exports, __filename, __dirname) {
// Every implemented command, keyed by its Rcmdr command id.
module.exports = Object.assign({},
  require('./system'), require('./data'), require('./stats'),
  require('./graphs'), require('./models'), require('./distributions'), require('./teachstat'), require('./teachstat-inference'), require('./teachstat-index'), require('./teachstat-data'));

  };
  __modules["vendor/rcmdr/catalog/models.js"] = function(require, module, exports, __filename, __dirname) {
// The Models menu, dialog by dialog as in Rcmdr: same fields, labels, defaults and generated code.
// Several dialogs change with the class of the active model; the hidden field `cls` holds it for `when`.
const lines = (...parts) => parts.flat().filter(x => x !== false && x !== undefined && x !== null && x !== '').join('\n');
const on = spec => ({ needsModel: true, ds: false, ...spec });
const simple = code => on({ code: (v, c) => code(c.model, c) });
const cls = { k: 'cls', type: 'hidden', def: c => c.modelClass || '' };
const isLm = v => v.cls === 'lm';
const isGlm = v => v.cls === 'glm';
const check = (k, text, on = false, extra = {}) => ({ k, type: 'flags', label: '', items: [[k, text, on]], ...extra });
const choice = (k, label, choices, def, extra = {}) => ({ k, type: 'choice', label, choices, ...(def !== undefined && { def }), ...extra });
const note = (k, text) => ({ k, type: 'note', heading: true, label: text });
const SANDWICH = [['HC0', 'HC0'], ['HC1', 'HC1'], ['HC2', 'HC2'], ['HC3', 'HC3'], ['HC4', 'HC4'], ['HAC', 'HAC']];
const sandwichFields = text => [check('sandwich', text, false, { when: isLm }),
  choice('sandwichType', 'Sandwich estimator', SANDWICH, 'HC3', { when: v => isLm(v) && v.sandwich.sandwich })];
const vcovArg = (v, m) => (isLm(v) && v.sandwich?.sandwich ? (v.sandwichType === 'HAC' ? `, vcov=vcovHAC(${m})` : `, vcov=hccm(${m}, type="${v.sandwichType.toLowerCase()}")`) : '');
const identify = (withNot = true) => choice('identify', 'Identify Points', [['auto', 'Automatically'], ['mouse', 'Interactively with mouse'], ...(withNot ? [['not', 'Do not identify']] : [])]);
// Mouse identification needs a window that takes clicks: R's own X11 window (the VS Code plot viewer cannot).
const withWindow = (v, code) => (v.identify === 'mouse' ? `x11(type="cairo")\n${code}` : code);
const idn = { k: 'idn', type: 'num', int: true, min: 0, def: '2', label: 'Number of points to identify  ' };
// The family of a GLM, read from R (Rcmdr chooses its tests with it).
const familyOf = async (ui, m) => (await ui.query(`if (inherits(${m}, "glm")) ${m}$family$family else ""`))?.[0] || '';
// "y ~ x1 + x2", as Rcmdr writes the active model's formula into lmtest calls.
const formulaOf = async (ui, m) => (await ui.query(`local({ f <- as.character(formula(${m})); paste(f[2], "~", f[3]) })`))?.[0];

const effectFields = (allLabel, expr) => [cls,
  choice('all', allLabel, [['TRUE', 'Yes'], ['FALSE', 'No']]),
  { k: 'predictors', type: 'rlist', label: 'Predictors (pick one or more)', expr: c => expr.replace(/\{m\}/g, c.model), when: v => v.all === 'FALSE' },
  check('partial', 'Plot partial residuals', false, { when: v => !['multinom', 'polr'].includes(v.cls) }),
  choice('style', 'Style of Graph', [['stacked', 'Stacked areas'], ['lines', 'Lines with confidence bands']], undefined, { when: v => ['multinom', 'polr'].includes(v.cls) }),
  { k: 'span', type: 'num', int: true, min: 5, max: 100, def: '50', label: 'Span for smooth', when: v => v.partial?.partial }];
const effectArgs = v => ['multinom', 'polr'].includes(v.cls) ? [`, axes=list(y=list(style="${v.style}"))`, '']
  : v.partial.partial ? [`, partial.residuals=list(span=${Number(v.span) / 100})`, ', residuals=TRUE'] : ['', ''];

// Fields shared by Rcmdr's two 3D model plots (rgl windows): scales, grid, ellipsoid, background, identification, rotations.
const AUTO = '<auto>';
const plot3dOptions = (identifyDefault, extra = []) => [
  { k: 'show', type: 'flags', label: '', items: [['scales', 'Show axis scales', true], ['grid', 'Show surface grid lines', true], ['ellipsoid', 'Plot 50% concentration ellipsoid', false]] },
  ...extra,
  choice('bg', 'Background Color', [['black', 'Black'], ['white', 'White']], 'white'),
  choice('identify', 'Identify Points', [['auto', 'Automatically'], ['mouse', 'Interactively with mouse'], ['not', 'Do not identify']], identifyDefault),
  { k: 'mouseNote', type: 'note', label: 'Drag the right mouse button to identify points,\nclick the right button to exit.', when: v => v.identify === 'mouse' },
  { ...idn, when: v => v.identify === 'auto' },
  { k: 'rotations', type: 'num', int: true, min: 0, max: 10, def: '0', label: 'Number of automatic rotations  ' }];
const plot3dArgs = (v, notIdentified, afterEllipsoid = '') => {
  const id = v.identify === 'auto' ? `, id=list(method='mahal', n =${v.idn})` : v.identify === 'mouse' ? ", id=list(method='identify')" : notIdentified;
  return `, bg="${v.bg}", axis.scales=${v.show.scales ? 'TRUE' : 'FALSE'}, grid=${v.show.grid ? 'TRUE' : 'FALSE'}, ellipsoid=${v.show.ellipsoid ? 'TRUE' : 'FALSE'}${afterEllipsoid}`
    + `${id}${v.rotations !== '0' ? `, revolutions = ${v.rotations}` : ''}`;
};

module.exports = {
  selectActiveModel: { ds: false, select: 'model' },
  // Only linear models have a dialog (the sandwich estimator); the others print their summary straight away.
  summarizeModel: on({ noForm: c => c.modelClass !== 'lm',
    fields: [cls, ...sandwichFields('Use sandwich estimator of    \ncoefficient standard errors')],
    code: (v, c) => (c.modelClass !== 'lm' ? `summary(${c.model}, cor=FALSE)`
      : v.sandwich.sandwich ? `summarySandwich(${c.model}, type="${v.sandwichType.toLowerCase()}")` : `summary(${c.model})`) }),
  compareCoefficients: { ds: false,
    fields: [{ k: 'ms', type: 'models', label: 'Select models (pick two or more)' }],
    code: v => `compareCoefs(${v.ms.join(', ')})` },
  addObservationStatistics: on({ ds: true,
    fields: [{ k: 'stats', type: 'flags', label: '', items: [['fitted', 'Fitted values', true], ['residuals', 'Residuals', true], ['rstudent', 'Studentized residuals', true],
      ['hatvalues', 'Hat-values', true], ['cooks.distance', 'Cook\'s distances', true], ['obsNumbers', 'Observation indices', true]] }],
    code(v, c) {
      const adds = ['fitted', 'residuals', 'rstudent', 'hatvalues', 'cooks.distance'].filter(k => v.stats[k]).map(k => `\n  ${k}.${c.model} <- ${k}(${c.model})`);
      return `${c.ds}<- within(${c.ds}, {${adds.join('')}${v.stats.obsNumbers ? `\n  obsNumber <- 1:nrow(${c.ds})` : ''} \n})`;
    } }),
  aic: simple(m => `AIC(${m})`),
  bic: simple(m => `BIC(${m})`),
  stepwiseRegression: on({
    fields: [choice('direction', 'Direction', [['backward/forward', 'backward/forward'], ['forward/backward', 'forward/backward'], ['backward', 'backward'], ['forward', 'forward']]),
      choice('criterion', 'Criterion', [['BIC', 'BIC'], ['AIC', 'AIC']])],
    code: (v, c) => `stepwise(${c.model}, direction='${v.direction}', criterion='${v.criterion}')` }),
  subsetRegression: on({ ds: true,
    fields: [choice('criterion', 'Criterion for Model Plot', [['bic', 'BIC'], ['Cp', 'Mallows Cp'], ['adjr2', 'Adjusted R-sq.'], ['r2', 'R-squared']]),
      { k: 'nbest', type: 'num', int: true, min: 1, max: 10, def: '1', label: 'Number of best models\nof each size:' },
      { k: 'nvmax', type: 'text', optional: true, def: '', label: 'Maximum size:', pattern: /^\s*\d*\s*$/, error: 'Enter a whole number.', compact: true }],
    // Rcmdr's "Maximum size" starts at the number of predictors (at most 25).
    async after(v, ui) {
      v.formula = (await ui.query(`paste(sub("^[ ]*", "", deparse(formula(${ui.ctx.model}))), collapse = "")`))?.[0];
      if (!v.nvmax.trim()) v.nvmax = (await ui.query(`min(25, ncol(model.matrix(${ui.ctx.model})) - 1)`))?.[0] || '1';
      return Boolean(v.formula);
    },
    code: (v, c) => lines('library(leaps)', `plot(regsubsets(${v.formula}, data=${c.ds}, nbest=${v.nbest}, nvmax=${v.nvmax.trim()}), scale='${v.criterion}')`) }),
  confidenceIntervals: on({
    fields: [cls, note('n', 'Confidence Intervals for Individual Coefficients'),
      { k: 'level', type: 'num', min: 0.0001, max: 0.9999, def: '0.95', label: 'Confidence Level: ' },
      choice('statistic', 'Test Based On', [['LR', 'Likelihood-ratio statistic'], ['Wald', 'Wald statistic']], undefined, { when: isGlm })],
    async after(v, ui) {
      v.link = (await ui.query(`local({ m <- ${ui.ctx.model}; l <- if (isS4(m)) m@resp$family$link else m$family$link; if (is.null(l)) "" else l })`))?.[0] || '';
      return true;
    },
    code: (v, c) => lines(isGlm(v) ? `Confint(${c.model}, level=${v.level}, type="${v.statistic}")` : `Confint(${c.model}, level=${v.level})`,
      ['logit', 'log'].includes(v.link) && `Confint(${c.model}, level=${v.level}, type="${v.statistic || 'LR'}", exponentiate=TRUE)`) }),
  Bootstrap: on({
    fields: [cls, note('n', 'Bootstrap Confidence Intervals for Coefficients'),
      { k: 'level', type: 'num', min: 0.0001, max: 0.9999, def: '0.95', label: 'Confidence level:' },
      { k: 'samples', type: 'num', int: true, min: 1, def: '999', label: 'Number of bootstrap samples:' },
      choice('type', 'Type of Confidence Intervals', [['bca', 'BCa (adjusted percentile)'], ['norm', 'Normal theory'], ['basic', 'Basic bootstrap'], ['perc', 'Percentile']]),
      choice('method', 'Resampling Method', [['case', 'Case resampling'], ['residual', 'Residual resampling']], undefined, { when: isLm }),
      check('plot', 'Plot bootstrap samples', true)],
    code(v, c) {
      const boot = isLm(v) ? `Boot(${c.model}, R=${v.samples}, method="${v.method}")` : `Boot(${c.model}, R=${v.samples})`;
      if (!v.plot.plot) return `confint(${boot},  level=${v.level}, type="${v.type}")`;
      return lines(`.bs.samples <- ${boot}\nplotBoot(.bs.samples)`, `confint(.bs.samples, level=${v.level}, type="${v.type}")`, 'remove(.bs.samples)');
    } }),
  // The table of parameters and their names (b0, b1, ...) is shown as a list.
  DeltaMethodConfInt: on({
    fields: [note('n', 'Confidence Interval by the Delta Method'),
      { k: 'pars', type: 'rlist', min: 0, label: '', prompt: 'Parameter', labelColumn: 2,
        expr: c => `local({ p <- names(coef(${c.model})); paste0(if (p[1] == "(Intercept)") paste0("b", seq_along(p) - 1) else paste0("b", seq_along(p)), "\\t", p) })` },
      { k: 'level', type: 'num', min: 0.0001, max: 0.9999, def: '0.95', label: 'Confidence level:' },
      { k: 'expression', type: 'text', label: 'Expression to evaluate; use parameter names:', def: '', sample: 'b1/b2' }],
    code: (v, c) => `DeltaMethod(${c.model}, "${v.expression.trim()}", level=${v.level})` }),
  anovaTable: on({
    fields: [cls, choice('type', 'Type of Tests', [['I', 'Sequential ("Type I")'], ['II', 'Partial obeying marginality ("Type II")'], ['III', 'Partial ignoring marginality ("Type III")']], 'II'),
      ...sandwichFields('Use sandwich estimator of\ncoefficient covariance matrix   ')],
    check: v => (v.type === 'I' && isLm(v) && v.sandwich?.sandwich ? 'sandwich covariance matrix unavailable with type I tests' : undefined),
    async after(v, ui) { v.family = await familyOf(ui, ui.ctx.model); return true; },
    code(v, c) {
      const binpois = ['binomial', 'poisson'].includes(v.family);
      if (v.type === 'I') return isGlm(v) ? `anova(${c.model}, test="${binpois ? 'Chisq' : 'F'}")` : `anova(${c.model})`;
      if (isGlm(v)) return `Anova(${c.model}, type="${v.type}", test="${binpois ? 'LR' : 'F'}")`;
      return `Anova(${c.model}, type="${v.type}"${vcovArg(v, c.model)})`;
    } }),
  compareModels: { ds: false,
    fields: [{ k: 'm1', type: 'model', label: 'First model (pick one)' }, { k: 'm2', type: 'model', label: 'Second model (pick one)' }],
    check: v => (v.m1 === v.m2 ? 'You can\'t compare a model to itself.' : undefined),
    async after(v, ui) {
      v.family = await familyOf(ui, v.m1);
      if (v.family && v.family !== await familyOf(ui, v.m2)) { await ui.vscode.window.showWarningMessage(ui.t('Models do not have the same family.')); return false; }
      return true;
    },
    code: v => (v.family ? `anova(${v.m1}, ${v.m2}, test="${['binomial', 'poisson'].includes(v.family) ? 'Chisq' : 'F'}")` : `anova(${v.m1}, ${v.m2})`) },
  testLinearHypothesis: on({
    fields: [cls, { k: 'nrows', type: 'num', int: true, min: 1, max: 20, def: '1', label: 'Number of Rows:' },
      { k: 'matrix', type: 'table', rowsOf: 'nrows', colsExpr: c => `names(coef(${c.model}))`, rhsLabel: 'Right-hand side', cellDefault: '0',
        label: 'Enter hypothesis matrix and right-hand side vector:' },
      ...sandwichFields('Use sandwich estimator of\ncoefficient covariance matrix   ')],
    check: v => (v.matrix.cells.some(r => r.every(x => Number(x) === 0)) ? 'Hypothesis matrix contains a row of 0s' : undefined),
    async after(v, ui) { v.family = await familyOf(ui, ui.ctx.model); return true; },
    code(v, c) {
      const { cells, rhs } = v.matrix;
      const test = isGlm(v) ? (['binomial', 'poisson'].includes(v.family) ? ', test="Chisq"' : ', test="F"') : '';
      return `local({\n  .Hypothesis <- matrix(c(${cells.flat().join(',')}), ${cells.length}, ${cells[0].length}, byrow=TRUE)\n  .RHS <- c(${rhs.join(',')})` +
        `\n  linearHypothesis(${c.model}, .Hypothesis, rhs=.RHS${vcovArg(v, c.model)}${test})\n})`;
    } }),
  VIF: simple(m => `vif(${m})`),
  BreuschPaganTest: on({ ds: true,
    fields: [note('n', 'Score Test for Nonconstant Error Variance'), check('student', 'Studentized test statistic'),
      choice('var', 'Variance Formula', [['fitted', 'Fitted values'], ['predictors', 'Explanatory variables'], ['other', 'Other (specify)']]),
      { k: 'formula', type: 'formula', label: '', prompt: 'Variance Formula', hasLhs: false, when: v => v.var === 'other' }],
    async after(v, ui) { v.modelFormula = await formulaOf(ui, ui.ctx.model); return Boolean(v.modelFormula); },
    code(v, c) {
      const type = v.var === 'fitted' ? `, varformula = ~ fitted.values(${c.model})` : v.var === 'predictors' ? '' : `, varformula = ~${v.formula.rhs}`;
      return 'library(lmtest)\n' + `bptest(${v.modelFormula}${type}, studentize=${v.student.student ? 'TRUE' : 'FALSE'}, data=${c.ds})`;
    } }),
  DurbinWatsonTest: on({ ds: true,
    fields: [note('n', 'Test for First-Order Error Autocorrelation'),
      choice('alt', 'Alternative Hypothesis', [['greater', 'rho >  0'], ['two.sided', 'rho != 0'], ['less', 'rho <  0']])],
    async after(v, ui) { v.modelFormula = await formulaOf(ui, ui.ctx.model); return Boolean(v.modelFormula); },
    code: (v, c) => 'library(lmtest)\n' + `dwtest(${v.modelFormula}, alternative="${v.alt}", data=${c.ds})` }),
  RESETtest: on({ ds: true,
    fields: [note('n', 'Test for Nonlinearity'),
      { k: 'powers', type: 'flags', label: 'Powers to Include', items: [['square', '2 (squares)', true], ['cube', '3 (cubes)   ', true]] },
      choice('type', 'Type of Test', [['regressor', 'Explanatory variables'], ['fitted', 'Fitted values'], ['princomp', 'First principal component']])],
    check: v => (!v.powers.square && !v.powers.cube ? 'No powers are checked.' : undefined),
    async after(v, ui) { v.modelFormula = await formulaOf(ui, ui.ctx.model); return Boolean(v.modelFormula); },
    code: (v, c) => 'library(lmtest)\n' + `resettest(${v.modelFormula}, power=${v.powers.square && v.powers.cube ? '2:3' : v.powers.square ? '2' : '3'}, type="${v.type}", data=${c.ds})` }),
  OutlierTest: simple(m => `outlierTest(${m})`),
  transformResponse: on({
    fields: [choice('family', 'Transformation Family', [['bcPower', 'Box-Cox'], ['bcnPower', 'Box-Cox with negatives'], ['yjPower', 'Yeo-Johnson']])],
    code: (v, c) => `summary(powerTransform(${c.model}, family="${v.family}"))` }),
  plotModel: simple(m => lines('oldpar <- par(oma=c(0,0,3,0), mfrow=c(2,2))', `plot(${m})`, 'par(oldpar)')),
  residualQQPlot: on({
    fields: [check('simulate', 'Simulated confidence envelope', true), identify(), idn],
    code: (v, c) => withWindow(v, `qqPlot(${c.model}, simulate=${v.simulate.simulate ? 'TRUE' : 'FALSE'}, id=list(${v.identify === 'mouse' ? 'method="identify"' : `method="y", n=${v.identify === 'not' ? 0 : v.idn}`}))`) }),
  CRPlots: on({ fields: [{ k: 'span', type: 'num', int: true, min: 5, max: 100, def: '50', label: 'Span for smooth' }],
    code: (v, c) => `crPlots(${c.model}, smooth=list(span=${Number(v.span) / 100}))` }),
  AVPlots: on({ fields: [identify(), idn],
    code: (v, c) => withWindow(v, `avPlots(${c.model}, id=list(${v.identify === 'mouse' ? 'method="identify"' : `method="mahal", n=${v.identify === 'not' ? 0 : v.idn}`}))`) }),
  CRPlot3D: on({ ds: true, pkgs: ['rgl', 'mgcv'],
    fields: [{ k: 'x', type: 'rlist', label: 'Explanatory variables (pick two)', min: 2, max: 2, selectN: 2,
      expr: c => `intersect(names(Filter(is.numeric, ${c.ds})), all.vars(formula(${c.model})[[3]]))` },
      ...plot3dOptions('not', [{ k: 'dfNonpar', type: 'text', label: 'Smooth regression   df = ', def: AUTO, compact: true }])],
    check: v => (v.x.length !== 2 ? 'You must select 2 explanatory variables.' : undefined),
    code: (v, c) => `library(rgl)\ncrPlot3d(${c.model}, "${v.x[0]}", "${v.x[1]}"${plot3dArgs(v, '', `, df.mgcv = ${v.dfNonpar.trim() === AUTO ? 'NULL' : Number(v.dfNonpar)}`)})` }),
  AVPlot3D: on({ ds: true, pkgs: ['rgl'],
    fields: [{ k: 'x', type: 'rlist', label: 'Coefficients (pick two)', min: 2, max: 2, selectN: 2, expr: c => `setdiff(names(coef(${c.model})), "(Intercept)")` },
      ...plot3dOptions('auto', [{ k: 'surfaces', type: 'flags', label: 'Surfaces to Fit', items: [['linear', 'Linear least-squares', true], ['robust', 'Robust linear regression', false]] }])],
    check: v => (v.x.length !== 2 ? 'You must select 2 coefficients.' : undefined),
    code(v, c) {
      const fits = ['linear', 'robust'].filter(s => v.surfaces[s]).map(s => `"${s}"`);
      const fit = !fits.length ? ', surface=FALSE' : fits.length === 1 ? `, fit=${fits[0]}` : `, fit=c(${fits.join(',')})`;
      return `library(rgl)\navPlot3d(${c.model}, "${v.x[0]}", "${v.x[1]}"${plot3dArgs(v, ', id=FALSE')}${fit})`;
    } }),
  InfluencePlot: on({ fields: [identify(false), idn],
    code: (v, c) => withWindow(v, `influencePlot(${c.model}, id=list(${v.identify === 'mouse' ? 'method="identify"' : `method="noteworthy", n=${v.idn}`}))`) }),
  InfluenceIndexPlot: on({
    fields: [identify(false), idn,
      { k: 'vars', type: 'flags', label: 'Case statistics to plot', items: [['Cook', 'Cook\'s distances', true], ['Studentized', 'Studentized residuals', true], ['Bonf', 'Bonferroni p-values', true], ['hat', 'Hat-values', true]] }],
    check: v => (!Object.values(v.vars).some(Boolean) ? 'No statistics selected.' : undefined),
    code: (v, c) => withWindow(v, `influenceIndexPlot(${c.model}, id=list(${v.identify === 'mouse' ? 'method="identify"' : `method="y", n=${v.idn}`}), vars=c(${Object.keys(v.vars).filter(k => v.vars[k]).map(k => `"${k}"`).join(', ')}))`) }),
  effectPlots: on({
    fields: effectFields('Plot All High-Order Effects?', 'all.vars(formula({m})[[3]])'),
    check: v => (v.all === 'FALSE' && !(v.predictors || []).length ? 'No predictors selected.' : undefined),
    code(v, c) {
      const [after, inner] = effectArgs(v);
      return v.all === 'TRUE' ? `plot(allEffects(${c.model}${inner})${after})`
        : `plot(Effect(c(${v.predictors.map(p => `"${p}"`).join(', ')}), ${c.model}${inner})${after})`;
    } }),
  predictorEffectPlots: on({
    fields: effectFields('Plot all predictor effects?', 'all.vars(formula({m})[[3]])'),
    check: v => (v.all === 'FALSE' && !(v.predictors || []).length ? 'No predictors selected.' : undefined),
    code(v, c) {
      const [after, inner] = effectArgs(v);
      return v.all === 'TRUE' ? `plot(predictorEffects(${c.model}${inner})${after})`
        : `plot(predictorEffects(${c.model}, c(${v.predictors.map(p => `"${p}"`).join(', ')})${inner})${after})`;
    } })
};

  };
  __modules["vendor/rcmdr/catalog/stats.js"] = function(require, module, exports, __filename, __dirname) {
const { rs, rbool, isNumber } = require('../lib/rhelpers');

// The Statistics menu, dialog by dialog as in Rcmdr: same fields, labels, defaults and generated code.
const model = prefix => ({ activeModel: v => v.name, fresh: prefix });
const lines = (...parts) => parts.flat().filter(x => x !== false && x !== undefined && x !== null && x !== '').join('\n');
const quoted = xs => xs.map(x => `"${x}"`);
const vec = xs => (xs.length === 1 ? `"${xs[0]}"` : `c(${quoted(xs).join(', ')})`);
const lib = pkg => `library(${pkg})`;
const check = (k, text, on = false) => ({ k, type: 'flags', label: '', items: [[k, text, on]] });
const heading = (k, text, when) => ({ k, type: 'note', heading: true, label: text, ...(when && { when }) });
const nameField = prefix => ({ k: 'name', type: 'name', label: 'Enter name for model:', def: c => c.fresh(prefix) });
const ALL_CASES = '<all valid cases>';
const subsetField = { k: 'subset', type: 'text', optional: true, def: ALL_CASES, label: 'Subset expression', sample: 'n1 > 0.5' };
const subsetArg = v => (v.subset && v.subset.trim() && v.subset.trim() !== ALL_CASES ? `, subset=${v.subset.trim()}` : '');
const weightsField = { k: 'w', type: 'var', kind: 'numeric', optional: true, compact: true, label: 'Weights' };
const weightsArg = v => (v.w ? `, weights=${v.w}` : '');
const formulaField = (extra = {}) => ({ k: 'formula', type: 'formula', label: 'Model Formula', ...extra });
const formulaOf = v => `${v.formula.lhs} ~ ${v.formula.rhs}`;
const conf = (label = 'Confidence Level: ', def = '.95') => ({ k: 'conf', type: 'num', label, def, min: 0.0001, max: 0.9999 });
const choice = (k, label, choices, def) => ({ k, type: 'choice', label, choices, ...(def !== undefined && { def }) });
const alternative = (less = 'Difference < 0', greater = 'Difference > 0', two = 'Two-sided') =>
  choice('alt', 'Alternative Hypothesis', [['two.sided', two], ['less', less], ['greater', greater]]);
const wilcoxType = choice('test', 'Type of Test', [['default', 'Default'], ['exact', 'Exact'], ['normal', 'Normal approximation'], ['correct', 'Normal approximation with\ncontinuity correction']]);
const percents = (withTotal = true) => choice('percents', 'Compute Percentages',
  [['row', 'Row percentages'], ['column', 'Column percentages'], ...(withTotal ? [['total', 'Percentages of total']] : []), ['none', 'No percentages']], 'none');
const testsFlags = (label = 'Hypothesis Tests') => ({ k: 'tests', type: 'flags', label,
  items: [['chisq', 'Chi-square test of independence', true], ['comp', 'Components of chi-square statistic', false], ['expected', 'Print expected frequencies', false], ['fisher', 'Fisher\'s exact test', false]] });
// A fraction such as 1/3 typed in a probability box.
const fraction = text => { const m = String(text).trim().match(/^([-+]?[\d.]+(?:e[-+]?\d+)?)\s*\/\s*([\d.]+(?:e[-+]?\d+)?)$/i); return m ? Number(m[1]) / Number(m[2]) : isNumber(String(text)) ? Number(text) : NaN; };
const slider = (k, label, min, max, def) => ({ k, type: 'num', int: true, min, max, def: String(def), label });

// Rcmdr's GLM families, the links each one offers and its canonical link.
const FAMILIES = ['gaussian', 'binomial', 'poisson', 'Gamma', 'inverse.gaussian', 'quasibinomial', 'quasipoisson'];
const LINKS = { gaussian: ['identity', 'inverse', 'log'], binomial: ['logit', 'probit', 'cloglog'], poisson: ['identity', 'log', 'sqrt'],
  Gamma: ['identity', 'inverse', 'log'], 'inverse.gaussian': ['identity', 'inverse', 'log', '1/mu^2'], quasibinomial: ['logit', 'probit', 'cloglog'], quasipoisson: ['identity', 'log', 'sqrt'] };
const CANONICAL = { gaussian: 'identity', binomial: 'logit', poisson: 'log', Gamma: 'inverse', 'inverse.gaussian': '1/mu^2', quasibinomial: 'logit', quasipoisson: 'log' };
const familyFields = [choice('family', 'Family (double-click to select)', FAMILIES.map(f => [f, f]), 'binomial'),
  { ...choice('link', 'Link function', v => (LINKS[v.family] || []).map(l => [l, l])), defFor: v => CANONICAL[v.family] }];
const expCoef = (v, name) => [(['binomial', 'quasibinomial'].includes(v.family) && v.link === 'logit') && `exp(coef(${name}))  # Exponentiated coefficients ("odds ratios")`,
  (['poisson', 'quasipoisson'].includes(v.family) && v.link === 'log') && `exp(coef(${name}))  # Exponentiated coefficients`];

// The "Options" tab of the repeated-measures dialogs.
const repeatedOptions = [
  heading('h3', 'Hypothesis Tests'),
  choice('testStatistic', 'Multivariate Test Statistic', [['Pillai', 'Pillai'], ['Wilks', 'Wilks'], ['Hotelling', 'Hotelling-Lawley'], ['Roy', 'Roy']]),
  choice('test', 'Tests to Perform', [['multivariate', 'Multivariate'], ['univariate', 'Univariate']]),
  heading('h4', 'Repeated-Measures Means'),
  check('plot', 'Plot response means by factors'), check('print', 'Print means and standard deviations by factors'),
  { k: 'bsfactors', type: 'var', kind: 'factor', multi: true, min: 0, label: 'Between-Subjects Factors (pick zero or more)' },
  { k: 'xvar', type: 'text', label: 'X-axis factor: ', def: '<auto>' },
  { k: 'trace', type: 'text', label: 'Trace factor: ', def: '<auto>' },
  { k: 'response', type: 'name', label: 'Response name: ', def: 'score' }];
const repeatedPlot = (v, c, responses, names, levels) => {
  if (!v.plot.plot && !v.print.print) return false;
  const between = v.bsfactors.length ? `, between.names=c(${quoted(v.bsfactors).join(', ')})` : '';
  const trace = v.trace.trim() === '<auto>' || !v.trace.trim() ? '' : `, trace="${v.trace.trim()}"`;
  const xvar = v.xvar.trim() === '<auto>' || !v.xvar.trim() ? '' : `, xvar="${v.xvar.trim()}"`;
  const withinNames = names.length === 1 ? `"${names[0]}"` : `c(${quoted(names).join(', ')})`;
  return `repeatedMeasuresPlot(${c.ds}, within=c(${quoted(responses).join(', ')}), within.names=${withinNames}, within.levels=list(` +
    names.map((n, i) => `${n}=c(${quoted(levels[i]).join(', ')})`).join(', ') + `), print.tables=${rbool(v.print.print)}, plot.means=${rbool(v.plot.plot)}${between}${trace}${xvar}, response.name="${v.response}")`;
};
const anovaRM = (v, c, responses, idata, idesign) => {
  const formula = `cbind(${responses.join(', ')}) ~ ${v.formula.rhs || '1'}`;
  return v.test === 'multivariate'
    ? `Anova(lm(${formula}, data=${c.ds}), idata=${idata}, idesign = ~${idesign}, test.statistic="${v.testStatistic}")`
    : `summary(Anova(lm(${formula}, data=${c.ds}), idata=${idata}, idesign = ~${idesign}), univariate=TRUE, multivariate=FALSE)`;
};

const CFA_SLOTS = [1, 2, 3, 4, 5, 6];
const CFA_INDICES = ['AIC', 'BIC', 'GFI', 'AGFI', 'RMSEA', 'NFI', 'NNFI', 'CFI', 'RNI', 'IFI', 'SRMR', 'AICc', 'CAIC'];

// The model matrix an hclust solution was computed from, read back from its call (as Rcmdr does).
const hclustMatrix = h => `local({ cl <- ${h}$call$d; while (is.call(cl) && !identical(cl[[1]], as.name("model.matrix"))) cl <- cl[[2]]; paste(deparse(cl, width.cutoff = 500), collapse = " ") })`;
const clusterMatrix = (v, c) => {
  const dset = v.subset.trim() === ALL_CASES || !v.subset.trim() ? c.ds : `${c.ds}[${c.ds}$${v.subset.trim()}, ]`;
  return [dset, (sep) => `model.matrix(~-1 + ${v.xs.join(sep)}, ${dset})`];
};

const tests = {
  summarizeDataSet: { code: (v, c) => `summary(${c.ds})` },
  numericalSummaries: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, label: 'Variables (pick one or more)' },
      { k: 'g', type: 'var', kind: 'factor', optional: true, label: 'Summarize by groups' },
      { k: 'stats', type: 'flags', label: '', items: [['mean', 'Mean', true], ['sd', 'Standard Deviation', true], ['se(mean)', 'Standard Error of Mean', false],
        ['var', 'Variance', false], ['IQR', 'Interquartile Range', true], ['cv', 'Coefficient of Variation', false], ['counts', 'Frequency Counts', false]] },
      check('quantiles', 'Quantiles:', true),
      { k: 'q', type: 'text', label: '', prompt: 'Quantiles:', def: '0, .25, .5, .75, 1', when: v => v.quantiles.quantiles },
      { k: 'sk', type: 'flags', label: '', items: [['skewness', 'Skewness', false], ['kurtosis', 'Kurtosis', false]] },
      choice('type', '', [['1', 'Type 1'], ['2', 'Type 2'], ['3', 'Type 3']], '2')],
    check: v => (!Object.values(v.stats).some(Boolean) && !v.quantiles.quantiles && !Object.values(v.sk).some(Boolean) ? 'No statistics selected.' : undefined),
    // Frequency counts by groups go level by level.
    async after(v, ui) { v.levels = v.stats.counts && v.g ? await ui.query(`levels(as.factor(${ui.ctx.ds}$${v.g}))`) || [] : []; return true; },
    code(v, c) {
      const order = ['mean', 'sd', 'se(mean)', 'var', 'IQR', 'quantiles', 'cv', 'skewness', 'kurtosis'];
      const on = { ...v.stats, quantiles: v.quantiles.quantiles, ...v.sk };
      const stats = order.filter(s => on[s]);
      const quants = `c(${(v.q || '').replace(/ /g, ',').replace(/,+/g, ',')})`;
      const type = on.skewness || on.kurtosis ? `, type="${v.type}"` : '';
      const ds = `${c.ds}[,${vec(v.xs)}, drop=FALSE]`;
      const out = [];
      if (stats.length) out.push(`numSummary(${ds}, ${v.g ? `groups=${c.ds}$${v.g}, ` : ''}statistics=c(${quoted(stats).join(', ')}), quantiles=${quants}${type})`);
      if (v.stats.counts) {
        const discrete = v.xs.filter(x => c.isDiscrete?.(x)), continuous = v.xs.filter(x => !c.isDiscrete?.(x));
        const sel = xs => (xs.length === 1 ? `"${xs[0]}"` : `c(${quoted(xs).join(', ')})`);
        if (v.g) {
          for (const level of v.levels) {
            if (continuous.length) out.push(`binnedCounts(${c.ds}[${c.ds}$${v.g} == '${level}', ${sel(continuous)}, drop=FALSE])\n  # ${v.g} = ${level}`);
            if (discrete.length) out.push(`discreteCounts(${c.ds}[${c.ds}$${v.g} == '${level}', ${sel(discrete)}, drop=FALSE])\n  # ${v.g} = ${level}`);
          }
        } else {
          if (continuous.length) out.push(`binnedCounts(${c.ds}[,${sel(continuous)}, drop=FALSE])`);
          if (discrete.length) out.push(`discreteCounts(${c.ds}[,${sel(discrete)}, drop=FALSE])`);
        }
      }
      return out.join('\n');
    } },
  frequencyDistribution: {
    fields: [{ k: 'xs', type: 'var', kind: 'factor', multi: true, label: 'Variables (pick one or more)' },
      check('gof', 'Chi-square goodness-of-fit test (for one variable only)')],
    check: v => (v.xs.length > 1 && v.gof.gof ? 'Goodness-of-fit test not available when more than one variable is selected.' : undefined),
    // "Goodness-of-Fit Test": a hypothesized probability for each level, 1/k by default.
    async after(v, ui) {
      if (!v.gof.gof) return true;
      const levels = await ui.query(`levels(as.factor(${ui.ctx.ds}$${v.xs[0]}))`) || [];
      v.probs = [];
      for (const level of levels) {
        const text = await ui.text({ label: `${ui.t('Goodness-of-Fit Test')} — ${ui.t('Hypothesized probabilities:   ')} ${level}`, def: `1/${levels.length}`,
          validate: s => fraction(s) >= 0 ? undefined : ui.t('Probabilities must be non-negative.') });
        if (text === undefined) return false;
        v.probs.push(fraction(text));
      }
      const sum = v.probs.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 1) > 0.001) v.probs = v.probs.map(p => p / sum);
      return true;
    },
    code: (v, c) => v.xs.map(x => lines(`local({\n  .Table <- with(${c.ds}, table(${x}))`, '  cat("\\ncounts:\\n")', '  print(.Table)',
      '  cat("\\npercentages:\\n")', '  print(round(100*.Table/sum(.Table), 2))',
      v.gof.gof ? `  .Probs <- c(${v.probs.join(',')}) \n  chisq.test(.Table, p=.Probs)\n})` : '})')).join('\n') },
  countMissing: { code: (v, c) => `sapply(${c.ds}, function(x)(sum(is.na(x)))) # NA counts` },
  statisticsTable: {
    fields: [{ k: 'gs', type: 'var', kind: 'factor', multi: true, label: 'Factors (pick one or more)' },
      { k: 'ys', type: 'var', kind: 'numeric', multi: true, label: 'Response variables (pick one or more)' },
      choice('stat', 'Statistic', [['mean', 'Mean'], ['median', 'Median'], ['sd', 'Standard deviation'], ['IQR', 'Interquartile range'], ['other', 'Other (specify)']]),
      { k: 'other', type: 'text', label: '', prompt: 'Other (specify)', def: '', optional: true, sample: 'max', when: v => v.stat === 'other' }],
    check: v => (v.stat === 'other' && !v.other.trim() ? 'A value is required.' : undefined),
    code(v, c) {
      const stat = v.stat === 'other' ? v.other.trim() : v.stat;
      return v.ys.map(y => lines(v.ys.length > 1 && `# Table for ${y}:`,
        `Tapply(${y} ~ ${v.gs.join(' + ')}, ${stat}, na.action=na.omit, data=${c.ds}) # ${stat} by groups`)).join('\n');
    } },
  correlationMatrix: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, min: 2, label: 'Variables (pick two or more)' },
      choice('type', 'Type of Correlations', [['Pearson', 'Pearson product-moment'], ['Spearman', 'Spearman rank-order'], ['partial', 'Partial']]),
      choice('use', 'Observations to Use', [['complete', 'Complete observations'], ['pairwise.complete', 'Pairwise-complete observations']]),
      check('p', 'Pairwise p-values')],
    check: v => (v.type === 'partial' && v.xs.length < 3 ? 'Fewer than 3 variables selected\nfor partial correlations.' : undefined),
    code(v, c) {
      const data = `${c.ds}[,c(${quoted(v.xs).join(',')})]`;
      if (v.type === 'partial') return `partial.cor(${data}${v.p.p ? ', tests=TRUE' : ''}, use="${v.use}")`;
      if (!v.p.p) return `cor(${data}${v.type === 'Spearman' ? ', method="spearman"' : ''}, use="${v.use}")`;
      return lines(lib('Hmisc'), `rcorr.adjust(${data}, type="${v.type.toLowerCase()}", use="${v.use}")`);
    } },
  correlationTest: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, min: 2, max: 2, label: 'Variables (pick two)' },
      choice('method', 'Type of Correlation', [['pearson', 'Pearson product-moment'], ['spearman', 'Spearman rank-order'], ['kendall', 'Kendall\'s tau']]),
      alternative('Correlation < 0', 'Correlation > 0')],
    code: (v, c) => `with(${c.ds}, cor.test(${v.xs[0]}, ${v.xs[1]}, alternative="${v.alt}", method="${v.method}"))` },
  NormalityTest: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable (pick one)' },
      choice('test', 'Normality Test', [['shapiro.test', 'Shapiro-Wilk'], ['ad.test', 'Anderson-Darling'], ['cvm.test', 'Cramer-von Mises'],
        ['lillie.test', 'Lilliefors (Kolmogorov-Smirnov)'], ['sf.test', 'Shapiro-Francia'], ['pearson.test', 'Pearson chi-square']]),
      { k: 'bins', type: 'text', label: 'Number of bins\nfor Pearson chi-square', def: '<auto>', compact: true },
      { k: 'g', type: 'var', kind: 'factor', optional: true, label: 'Test by groups' }],
    check: v => (v.bins.trim() !== '<auto>' && !(Number(v.bins) >= 4) ? 'Number of bins must be a number >= 4' : undefined),
    code(v, c) {
      const bins = v.test !== 'pearson.test' || v.bins.trim() === '<auto>' ? '' : `, n.classes=${v.bins.trim()}`;
      return v.g ? `normalityTest(${v.x} ~ ${v.g}, test="${v.test}", data=${c.ds}${bins})` : `normalityTest(~${v.x}, test="${v.test}", data=${c.ds}${bins})`;
    } },
  transformVariables: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, label: 'Select variables to transform (one or more)' },
      choice('family', 'Transformation Family', [['bcPower', 'Box-Cox'], ['bcnPower', 'Box-Cox with negatives'], ['yjPower', 'Yeo-Johnson']]),
      formulaField({ label: '', prompt: 'Model Formula', hasLhs: false, optional: true })],
    code: (v, c) => `summary(powerTransform(${v.xs.length > 1 ? `cbind(${v.xs.join(', ')})` : v.xs[0]} ~ ${v.formula.rhs || '1'}, data=${c.ds}, family="${v.family}"))` },

  twoWayTable: {
    fields: [{ k: 'row', type: 'var', kind: 'factor', label: 'Row variable (pick one)' },
      { k: 'col', type: 'var', kind: 'factor', exclude: ['row'], label: 'Column variable (pick one)' }, subsetField,
      percents(), testsFlags()],
    code(v, c) {
      const t = v.tests;
      return lines(`local({\n  .Table <- xtabs(~${v.row}+${v.col}, data=${c.ds}${subsetArg(v)})\n  cat("\\nFrequency table:\\n")\n  print(.Table)`,
        v.percents === 'row' && '  cat("\\nRow percentages:\\n")\n  print(rowPercents(.Table))',
        v.percents === 'column' && '  cat("\\nColumn percentages:\\n")\n  print(colPercents(.Table))',
        v.percents === 'total' && '  cat("\\nTotal percentages:\\n")\n  print(totPercents(.Table))',
        t.chisq && '  .Test <- chisq.test(.Table, correct=FALSE)\n  print(.Test)',
        t.chisq && t.expected && '  cat("\\nExpected counts:\\n")\n  print(.Test$expected)',
        t.chisq && t.comp && '  cat("\\nChi-square components:\\n")\n  print(round(.Test$residuals^2, 2))',
        t.fisher && '  print(fisher.test(.Table))', '})');
    } },
  twoWayTableFromCounts: {
    fields: [{ k: 'row', type: 'var', kind: 'factor', label: 'Row variable' }, { k: 'col', type: 'var', kind: 'factor', exclude: ['row'], label: 'Column variable' },
      { k: 'count', type: 'var', kind: 'numeric', label: 'Count variable' }, percents(), testsFlags()],
    code(v, c) {
      const t = v.tests;
      return [`local({\n  .Table <- xtabs(${v.count}~${v.row}+${v.col}, data=${c.ds})\n  cat("\\nFrequency table:\\n")\n  print(addmargins(.Table))\n`,
        v.percents === 'row' && '  cat("\\nRow percentages:\\n")\n  print(rowPercents(.Table))\n',
        v.percents === 'column' && '  cat("\\nColumn percentages:\\n")\n  print(colPercents(.Table))\n',
        v.percents === 'total' && '  cat("\\nTotal percentages:\\n")\n  print(totPercents(.Table))\n',
        (t.chisq || t.expected || t.comp) && '  .Test <- chisq.test(.Table, correct=FALSE)\n', t.chisq && '  print(.Test)\n',
        t.expected && `  cat("${t.chisq ? '' : '\\n'}Expected counts:\\n")\n  print(.Test$expected)\n`,
        t.comp && '  cat("\\nChi-square components:\\n")\n  print(round(.Test$residuals^2, 2))\n',
        t.fisher && '  print(fisher.test(.Table))\n', '})'].filter(Boolean).join('');
    } },
  multiWayTable: {
    fields: [{ k: 'row', type: 'var', kind: 'factor', label: 'Row variable (pick one)' },
      { k: 'col', type: 'var', kind: 'factor', exclude: ['row'], label: 'Column variable (pick one)' },
      { k: 'controls', type: 'var', kind: 'factor', multi: true, exclude: ['row', 'col'], label: 'Control variable(s) (pick one or more)' },
      subsetField, percents(false)],
    code: (v, c) => lines(`local({\n  .Table <- xtabs(~${v.row}+${v.col}+${v.controls.join('+')}, data=${c.ds}${subsetArg(v)})\n  cat("\\nFrequency table:\\n")\n  print(.Table)`,
      v.percents === 'row' && '  cat("\\nRow percentages:\\n")\n  print(rowPercents(.Table))',
      v.percents === 'column' && '  cat("\\nColumn percentages:\\n")\n  print(colPercents(.Table))') + ' \n})' },
  enterTable: { ds: false,
    fields: [slider('nrows', 'Number of Rows:', 2, 10, 2), slider('ncols', 'Number of Columns:', 2, 10, 2),
      { k: 'rowvar', type: 'text', optional: true, label: 'Name for Row Variable (optional): ', def: '' },
      { k: 'colvar', type: 'text', optional: true, label: 'Name for Column Variable (optional): ', def: '' },
      { k: 'table', type: 'table', rowsOf: 'nrows', colsOf: 'ncols', label: 'Enter counts:' },
      percents(), testsFlags('Hypothesis Test')],
    code(v) {
      const { rows, cols, cells } = v.table, t = v.tests;
      const rowvar = v.rowvar.trim() || 'rows', colvar = v.colvar.trim() || 'columns';
      return lines(`.Table <- matrix(c(${cells.flat().join(',')}), ${rows.length}, ${cols.length}, byrow=TRUE)`,
        `dimnames(.Table) <- list("${rowvar}"=c(${quoted(rows).join(', ')}), "${colvar}"=c(${quoted(cols).join(', ')}))`, '.Table  # Counts',
        v.percents === 'row' && 'rowPercents(.Table) # Row Percentages', v.percents === 'column' && 'colPercents(.Table) # Column Percentages',
        v.percents === 'total' && 'totPercents(.Table) # Percentage of Total',
        t.chisq && '.Test <- chisq.test(.Table, correct=FALSE)', t.chisq && '.Test', t.chisq && t.expected && '.Test$expected # Expected Counts',
        t.chisq && t.comp && 'round(.Test$residuals^2, 2) # Chi-square Components', t.chisq && 'remove(.Test)',
        t.fisher && 'fisher.test(.Table)', 'remove(.Table)');
    } },

  singleSampleTTest: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable (pick one)' },
      alternative('Population mean < mu0', 'Population mean > mu0', 'Population mean != mu0'),
      { k: 'mu', type: 'num', label: 'Null hypothesis: mu = ', def: '0.0' }, conf()],
    code: (v, c) => `with(${c.ds}, (t.test(${v.x}, alternative='${v.alt}', mu=${v.mu}, conf.level=${v.conf})))` },
  independentSamplesTTest: {
    fields: [{ k: 'g', type: 'var', kind: 'twolevel', label: 'Groups (pick one)' }, { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' },
      alternative(), conf('Confidence Level'), choice('eq', 'Assume equal variances?', [['TRUE', 'Yes'], ['FALSE', 'No']], 'FALSE')],
    code: (v, c) => `t.test(${v.y}~${v.g}, alternative='${v.alt}', conf.level=${v.conf}, var.equal=${v.eq}, data=${c.ds})` },
  pairedTTest: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'First variable (pick one)' }, { k: 'y', type: 'var', kind: 'numeric', exclude: ['x'], label: 'Second variable (pick one)' },
      alternative(), conf('Confidence Level')],
    code: (v, c) => `with(${c.ds}, (t.test(${v.x}, ${v.y}, alternative='${v.alt}', conf.level=${v.conf}, paired=TRUE)))` },
  oneWayAnova: { ...model('AnovaModel'),
    fields: [nameField('AnovaModel'), { k: 'g', type: 'var', kind: 'factor', label: 'Groups (pick one)' },
      { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' },
      check('pairwise', 'Pairwise comparisons of means'), conf('Confidence Level: ', '0.95'),
      check('welch', 'Welch F-test not assuming equal variances')],
    code(v, c) {
      const pairs = v.pairwise.pairwise && (c.nlevelsOf(v.g) ?? 3) >= 3;
      return lines(`${v.name} <- aov(${v.y} ~ ${v.g}, data=${c.ds})`, `summary(${v.name})`,
        `with(${c.ds}, numSummary(${v.y}, groups=${v.g}, statistics=c("mean", "sd")))`,
        pairs && lib('multcomp'),
        pairs && [`local({\n  .Pairs <- glht(${v.name}, linfct = mcp(${v.g} = "Tukey"))`, '  print(summary(.Pairs)) # pairwise tests',
          `  print(confint(.Pairs, level=${v.conf})) # confidence intervals`, `  print(cld(.Pairs, level=${+(1 - Number(v.conf)).toFixed(10)})) # compact letter display`,
          '  old.oma <- par(oma=c(0, 5, 0, 0))', '  plot(confint(.Pairs))', '  par(old.oma)\n})'].join('\n'),
        v.welch.welch && `oneway.test(${v.y} ~ ${v.g}, data=${c.ds}) # Welch test`);
    } },
  multiWayAnova: { ...model('AnovaModel'),
    fields: [nameField('AnovaModel'), { k: 'gs', type: 'var', kind: 'factor', multi: true, label: 'Factors (pick one or more)' },
      { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' }],
    code: (v, c) => lines(`${v.name} <- lm(${v.y} ~ ${v.gs.join('*')}, data=${c.ds}, contrasts=list(${v.gs.map(g => `${g} ="contr.Sum"`).join(', ')}))`,
      `Anova(${v.name})`, `Tapply(${v.y} ~ ${v.gs.join(' + ')}, mean, na.action=na.omit, data=${c.ds}) # means`,
      `Tapply(${v.y} ~ ${v.gs.join(' + ')}, sd, na.action=na.omit, data=${c.ds}) # std. deviations`, `xtabs(~ ${v.gs.join(' + ')}, data=${c.ds}) # counts`) },
  // Tabs "Design" and "Options" of Rcmdr, one after the other.
  oneWayRepeatedMeasures: {
    fields: [heading('h1', 'Within-Subject Factor'),
      { k: 'wsfactor', type: 'name', label: 'Name for the within-subjects factor: ', def: 'Trials' },
      { k: 'n1', type: 'note', label: 'Specify up to 8 levels (responses) and level names for the within-subjects factor' },
      ...Array.from({ length: 8 }, (_, i) => [
        { k: `level${i + 1}`, type: 'text', label: '', prompt: `Level-${i + 1}`, def: `Level-${i + 1}`, compact: true },
        { k: `rm${i + 1}`, type: 'var', kind: 'numeric', optional: true, compact: true, label: '', prompt: `Level-${i + 1}` }]).flat(),
      heading('h2', 'Between-Subjects Model Formula'), formulaField({ label: '', prompt: 'Between-Subjects Model Formula', hasLhs: false, optional: true }),
      ...repeatedOptions],
    check(v) {
      const rms = Array.from({ length: 8 }, (_, i) => v[`rm${i + 1}`]).filter(Boolean);
      if (rms.length < 2) return 'You must specify at least 2 responses';
      return new Set(rms).size !== rms.length ? 'Duplicate responses' : undefined;
    },
    code(v, c) {
      const rms = Array.from({ length: 8 }, (_, i) => [v[`rm${i + 1}`], v[`level${i + 1}`]]).filter(p => p[0]);
      const idata = `data.frame(${v.wsfactor}=factor(c(${rms.map(p => `'${p[1]}'`).join(', ')})))`;
      return lines(anovaRM(v, c, rms.map(p => p[0]), idata, v.wsfactor), repeatedPlot(v, c, rms.map(p => p[0]), [v.wsfactor], [rms.map(p => p[1])]));
    } },
  twoWayRepeatedMeasures: {
    fields: [heading('h1', 'Within-Subject Factors'),
      { k: 'rowfactor', type: 'name', label: 'Name for the within-subjects row factor: ', def: 'RowFactor' },
      { k: 'colfactor', type: 'name', label: 'Name for the within-subjects column factor: ', def: 'ColumnFactor' },
      { k: 'n1', type: 'note', label: 'Select up to 5 levels and level-names for each within-subjects factor' },
      ...Array.from({ length: 5 }, (_, j) => ({ k: `col${j + 1}`, type: 'text', label: '', prompt: `Column-${j + 1}`, def: `Column-${j + 1}`, compact: true })),
      ...Array.from({ length: 5 }, (_, i) => [
        { k: `row${i + 1}`, type: 'text', label: '', prompt: `Row-${i + 1}`, def: `Row-${i + 1}`, compact: true },
        ...Array.from({ length: 5 }, (_, j) => ({ k: `rm${i + 1}${j + 1}`, type: 'var', kind: 'numeric', optional: true, compact: true, label: '', prompt: `Row-${i + 1} × Column-${j + 1}` }))]).flat(),
      heading('h2', 'Between-Subjects Model Formula'), formulaField({ label: '', prompt: 'Between-Subjects Model Formula', hasLhs: false, optional: true }),
      ...repeatedOptions],
    check(v) {
      const grid = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => Boolean(v[`rm${i + 1}${j + 1}`])));
      const nrow = grid.filter(r => r[0]).length, ncol = grid[0].filter(Boolean).length;
      if (nrow < 2 || ncol < 2) return 'at least 2 rows and 2 columns of responses must be specified';
      return grid.some((r, i) => r.some((x, j) => x !== (i < nrow && j < ncol))) ? 'responses must be specified in a rectangle starting at the top left' : undefined;
    },
    code(v, c) {
      const rows = [0, 1, 2, 3, 4].filter(i => v[`rm${i + 1}1`]), cols = [0, 1, 2, 3, 4].filter(j => v[`rm1${j + 1}`]);
      const responses = cols.flatMap(j => rows.map(i => v[`rm${i + 1}${j + 1}`]));
      const rowLevels = rows.map(i => v[`row${i + 1}`]), colLevels = cols.map(j => v[`col${j + 1}`]);
      const idata = `data.frame(${v.rowfactor} = factor(rep(c(${rowLevels.map(l => `'${l}'`).join(', ')}),${cols.length})), ` +
        `${v.colfactor} = factor(rep(c(${colLevels.map(l => `'${l}'`).join(', ')}), each=${rows.length})))`;
      return lines(anovaRM(v, c, responses, idata, `${v.rowfactor}*${v.colfactor}`),
        repeatedPlot(v, c, responses, [v.rowfactor, v.colfactor], [rowLevels, colLevels]));
    } },

  singleProportionTest: {
    fields: [{ k: 'x', type: 'var', kind: 'twolevel', label: 'Variable (pick one)' },
      alternative('Population proportion < p0', 'Population proportion > p0', 'Population proportion != p0'),
      { k: 'p', type: 'num', min: 0, max: 1, def: '.5', label: 'Null hypothesis: p = ' }, conf(),
      choice('test', 'Type of Test', [['normal', 'Normal approximation'], ['corrected', 'Normal approximation with\ncontinuity correction'], ['exact', 'Exact binomial']])],
    code(v, c) {
      const start = `local({\n  .Table <- xtabs(~ ${v.x} , data= ${c.ds} )\n  cat("\\nFrequency counts (test is for first level):\\n")\n  print(.Table)`;
      return v.test === 'exact' ? `${start}\n  binom.test(rbind(.Table), alternative='${v.alt}', p=${v.p}, conf.level=${v.conf})\n})`
        : `${start}\n  prop.test(rbind(.Table), alternative='${v.alt}', p=${v.p}, conf.level=${v.conf}, correct=${rbool(v.test === 'corrected')})\n})`;
    } },
  twoSampleProportionsTest: {
    fields: [{ k: 'g', type: 'var', kind: 'twolevel', label: 'Groups (pick one)' },
      { k: 'x', type: 'var', kind: 'twolevel', exclude: ['g'], label: 'Response Variable (pick one)' }, alternative(), conf(),
      choice('test', 'Type of Test', [['normal', 'Normal approximation'], ['corrected', 'Normal approximation with\ncontinuity correction']])],
    code: (v, c) => `local({  .Table <- xtabs(~${v.g}+${v.x}, data=${c.ds})\n  cat("\\nPercentage table:\\n")\n  print(rowPercents(.Table))` +
      `\n  prop.test(.Table, alternative='${v.alt}', conf.level=${v.conf}, correct=${rbool(v.test === 'corrected')})\n})` },

  twoVariancesFTest: {
    fields: [{ k: 'g', type: 'var', kind: 'twolevel', label: 'Groups (pick one)' }, { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' },
      alternative('Ratio < 1', 'Ratio > 1'), conf('Confidence Level:  ')],
    code: (v, c) => lines(`Tapply(${v.y} ~ ${v.g}, var, na.action=na.omit, data=${c.ds}) # variances by group`,
      `var.test(${v.y} ~ ${v.g}, alternative='${v.alt}', conf.level=${v.conf}, data=${c.ds})`) },
  BartlettTest: {
    fields: [{ k: 'gs', type: 'var', kind: 'factor', multi: true, label: 'Factors (pick one or more)' }, { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' }],
    code: (v, c) => (v.gs.length === 1
      ? lines(`Tapply(${v.y} ~ ${v.gs[0]}, var, na.action=na.omit, data=${c.ds}) # variances by group`, `bartlett.test(${v.y} ~ ${v.gs[0]}, data=${c.ds})`)
      : lines(`Tapply(${v.y} ~ ${v.gs.join(' + ')}, var, na.action=na.omit, data=${c.ds}) # variances`, `bartlett.test(${v.y} ~ interaction(${v.gs.join(', ')}), data=${c.ds})`)) },
  LeveneTest: {
    fields: [{ k: 'gs', type: 'var', kind: 'factor', multi: true, label: 'Factors (pick one or more)' }, { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' },
      choice('center', 'Center', [['median', 'median'], ['mean', 'mean']])],
    code: (v, c) => (v.gs.length === 1
      ? lines(`Tapply(${v.y} ~ ${v.gs[0]}, var, na.action=na.omit, data=${c.ds}) # variances by group`, `leveneTest(${v.y} ~ ${v.gs[0]}, data=${c.ds}, center="${v.center}")`)
      : lines(`Tapply(${v.y} ~ ${v.gs.join(' + ')}, var, na.action=na.omit, data=${c.ds}) # variances`, `leveneTest(${v.y} ~ ${v.gs.join('*')}, data=${c.ds}, center="${v.center}")`)) },

  twoSampleWilcoxonTest: {
    fields: [{ k: 'g', type: 'var', kind: 'twolevel', label: 'Groups (pick one)' }, { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' },
      alternative(), wilcoxType],
    code: (v, c) => lines(`Tapply(${v.y} ~ ${v.g}, median, na.action=na.omit, data=${c.ds}) # medians by group`,
      v.test === 'default' ? `wilcox.test(${v.y} ~ ${v.g}, alternative="${v.alt}", data=${c.ds})`
        : `wilcox.test(${v.y} ~ ${v.g}, alternative='${v.alt}', exact=${rbool(v.test === 'exact')}, correct=${rbool(v.test === 'correct')}, data=${c.ds})`) },
  onesampleWilcoxonTest: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable (pick one)' }, alternative('mu < 0', 'mu > 0'), wilcoxType,
      { k: 'mu', type: 'num', label: 'Null hypothesis: mu =', def: '0.0' }],
    code: (v, c) => lines(`with(${c.ds}, median(${v.x}, na.rm=TRUE))`, `with(${c.ds}, mean(${v.x}, na.rm=TRUE))`,
      v.test === 'default' ? `with(${c.ds}, wilcox.test(${v.x}, alternative='${v.alt}', mu=${v.mu}))`
        : v.test === 'exact' ? `with(${c.ds}, wilcox.test(${v.x}, alternative='${v.alt}', mu=${v.mu}, exact=TRUE))`
          : `with(${c.ds}, wilcox.test(${v.x}, alternative='${v.alt}', mu=${v.mu}, correct=${rbool(v.test === 'correct')}, exact=FALSE))`) },
  pairedWilcoxonTest: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'First variable (pick one)' }, { k: 'y', type: 'var', kind: 'numeric', exclude: ['x'], label: 'Second variable (pick one)' },
      alternative(), wilcoxType],
    code: (v, c) => lines(`with(${c.ds}, median(${v.x} - ${v.y}, na.rm=TRUE)) # median difference`,
      v.test === 'default' ? `with(${c.ds}, wilcox.test(${v.x}, ${v.y}, alternative='${v.alt}', paired=TRUE))`
        : v.test === 'exact' ? `with(${c.ds}, wilcox.test(${v.x}, ${v.y}, alternative='${v.alt}', exact=TRUE, paired=TRUE))`
          : `with(${c.ds}, wilcox.test(${v.x}, ${v.y}, alternative='${v.alt}', correct=${rbool(v.test === 'correct')}, exact=FALSE, paired=TRUE))`) },
  KruskalWallisTest: {
    fields: [{ k: 'g', type: 'var', kind: 'factor', label: 'Groups (pick one)' }, { k: 'y', type: 'var', kind: 'numeric', label: 'Response Variable (pick one)' }],
    code: (v, c) => lines(`Tapply(${v.y} ~ ${v.g}, median, na.action=na.omit, data=${c.ds}) # medians by group`, `kruskal.test(${v.y} ~ ${v.g}, data=${c.ds})`) },
  FriedmanTest: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, min: 2, label: 'Repeated-Measures Variables (pick two or more)' }],
    code: (v, c) => `local({\n  .Responses <- na.omit(with(${c.ds}, cbind(${v.xs.join(', ')})))\n  cat("\\nMedians:\\n")\n  print(apply(.Responses, 2, median)) \n  friedman.test(.Responses)\n})` },

  Reliability: { fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, min: 3, label: 'Variables (pick three or more)' }],
    code: (v, c) => `reliability(cov(${c.ds}[,c(${quoted(v.xs).join(',')})], use="complete.obs"))` },
  principalComponents: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, min: 2, label: 'Variables (pick two or more)' }, subsetField,
      { k: 'opts', type: 'flags', label: '', items: [['correlations', 'Analyze correlation matrix', true], ['screeplot', 'Screeplot', false], ['addPC', 'Add principal components to data set', false]] }],
    check: v => (v.opts.addPC && v.subset.trim() && v.subset.trim() !== ALL_CASES ? 'Component scores are not available when subset is specified.' : undefined),
    // "Number of Components": how many to add to the data set.
    async after(v, ui) {
      if (!v.opts.addPC) return true;
      const n = await ui.text({ label: `${ui.t('Number of Components')} — ${ui.t('Number of components to retain:')} (1-${v.xs.length})`, def: '1',
        validate: s => /^\d+$/.test(s.trim()) && Number(s) >= 1 && Number(s) <= v.xs.length ? undefined : ui.t('The value must be at most {0}.', v.xs.length) });
      if (n === undefined) return false;
      v.ncomponents = Number(n);
      return true;
    },
    code(v, c) {
      const head = lines(`local({\n  .PC <- princomp(~${v.xs.join('+')}, cor=${rbool(v.opts.correlations)}, data=${c.ds}${subsetArg(v)})`, '  cat("\\nComponent loadings:\\n")',
        '  print(unclass(loadings(.PC)))', '  cat("\\nComponent variances:\\n")', '  print(.PC$sd^2)', '  cat("\\n")', '  print(summary(.PC))', v.opts.screeplot && '  screeplot(.PC)\n');
      const add = v.opts.addPC ? ['\n', `  ${c.ds} <<- within(${c.ds}, {`, ...Array.from({ length: v.ncomponents }, (_, i) => v.ncomponents - i).map(i => `    PC${i} <- .PC$scores[,${i}]`), '  })'].join('\n') : '';
      return `${head}${add}\n})`;
    } },
  factorAnalysis: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, min: 3, label: 'Variables (pick three or more)' }, subsetField,
      choice('rotation', 'Factor Rotation', [['none', 'None'], ['varimax', 'Varimax'], ['promax', 'Promax']], 'varimax'),
      choice('scores', 'Factor Scores', [['none', 'None'], ['Bartlett', 'Bartlett\'s method'], ['regression', 'Regression method']])],
    check: v => (v.scores !== 'none' && subsetArg(v) ? 'Factor scores are not available when subset is specified.' : undefined),
    // "Number of Factors": up to the most the variables allow.
    async after(v, ui) {
      const p = v.xs.length, max = Math.floor((2 * p + 1 - Math.sqrt(8 * p + 1)) / 2);
      if (max < 1) { await ui.vscode.window.showWarningMessage(ui.t('Too few variables selected')); return false; }
      if (max === 1) { v.nfactors = 1; return true; }
      const n = await ui.text({ label: `${ui.t('Number of Factors')} — ${ui.t('Number of factors to extract:')} (1-${max})`, def: '1',
        validate: s => /^\d+$/.test(s.trim()) && Number(s) >= 1 && Number(s) <= max ? undefined : ui.t('The value must be at most {0}.', max) });
      if (n === undefined) return false;
      v.nfactors = Number(n);
      return true;
    },
    code(v, c) {
      const head = `local({\n  .FA <- factanal(~${v.xs.join('+')}, factors=${v.nfactors}, rotation="${v.rotation}", scores="${v.scores}", data=${c.ds}${subsetArg(v)})\n  print(.FA)\n`;
      if (v.scores === 'none') return `${head}})`;
      const add = [`  ${c.ds} <<- within(${c.ds}, {`, ...Array.from({ length: v.nfactors }, (_, i) => v.nfactors - i).map(i => `    F${i} <- .FA$scores[,${i}]`), '  })'].join('\n');
      return `${head}${add}\n})`;
    } },
  // Rcmdr defines the factors one at a time with its "Define factor" button; here each factor has its slot.
  CFA: { pkgs: ['sem'],
    fields: [
      ...CFA_SLOTS.flatMap(k => [
        { k: `name${k}`, type: 'name', label: 'Name for factor:', def: `Factor.${k}`, when: v => k === 1 || (v[`vars${k - 1}`] || []).length >= 2 },
        { k: `vars${k}`, type: 'var', kind: 'numeric', multi: true, min: k === 1 ? 2 : 0, minOrNone: 2, label: 'Select variables\nloading on factor',
          when: v => k === 1 || (v[`vars${k - 1}`] || []).length >= 2 }]),
      choice('matrix', 'Matrix to Analyze', [['covariance', 'Covariance'], ['correlation', 'Correlation']]),
      choice('cor', 'Factor Correlations', [['correlated', 'Correlated'], ['orthogonal', 'Orthogonal']]),
      choice('identify', 'Identifying Constraints', [['factors', 'Factor variances set to 1'], ['loadings', 'First loading on each factor set to 1']]),
      { k: 'indices', type: 'flags', label: 'Fit Indices', items: CFA_INDICES.map(i => [i, i, i === 'AIC' || i === 'BIC']) },
      { k: 'robust', type: 'flags', label: ' ', items: [['robust', 'Robust standard errors', false]] }],
    code(v, c) {
      const factors = CFA_SLOTS.filter(k => (v[`vars${k}`] || []).length).map(k => [v[`name${k}`], v[`vars${k}`]]);
      const all = [...new Set(factors.flatMap(([, vs]) => vs))];
      const indices = CFA_INDICES.filter(i => v.indices[i]);
      return lines(lib('sem'), `local({\n  .model <- c(${factors.map(([n, vs]) => `'${n}: ${vs.join(', ')}'`).join(', ')})`,
        `  .model <- cfa(file=textConnection(.model), ${v.cor === 'correlated' ? '' : 'covs=NULL, '}reference.indicators=${rbool(v.identify === 'loadings')})`,
        `  .Data <- ${c.ds}[, c(${all.map(n => `'${n}'`).join(', ')})]`, v.matrix === 'correlation' && '  .Data <- as.data.frame(scale(.Data))',
        `  summary(sem(.model, data=.Data), robust=${rbool(v.robust.robust)}${indices.length ? `, fit.indices=c(${quoted(indices).join(',')})` : ''})\n})`);
    } },
  kmeansClustering: {
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, label: 'Variables (pick one or more)' }, subsetField,
      slider('k', 'Number of clusters:', 2, 10, 2), slider('seeds', 'Number of starting seeds:', 1, 20, 10), slider('iters', 'Maximum iterations:', 5, 30, 10),
      check('summary', 'Print cluster summary', true), check('plot', 'Bi-plot of clusters', true),
      check('assign', 'Assign clusters to\nthe data set         '),
      { k: 'variable', type: 'name', label: 'Assignment variable: ', def: 'KMeans', when: v => v.assign.assign }],
    code(v, c) {
      const [, xmat] = clusterMatrix(v, c), m = xmat(' + ');
      return lines(`.cluster <-  KMeans(${m}, centers = ${v.k}, iter.max = ${v.iters}, num.seeds = ${v.seeds})`,
        v.summary.summary && ['.cluster$size # Cluster Sizes', '.cluster$centers # Cluster Centroids', '.cluster$withinss # Within Cluster Sum of Squares',
          '.cluster$tot.withinss # Total Within Sum of Squares', '.cluster$betweenss # Between Cluster Sum of Squares'],
        v.plot.plot && `biplot(princomp(${m}), xlabs = as.character(.cluster$cluster))`,
        v.assign.assign && `${c.ds}$${v.variable} <- assignCluster(${m}, ${c.ds}, .cluster$cluster)`, 'remove(.cluster)');
    } },
  hierarchicalCluster: { activeHclust: true,
    fields: [{ k: 'name', type: 'name', label: 'Clustering solution name:', def: c => c.fresh('HClust') },
      { k: 'xs', type: 'var', kind: 'numeric', multi: true, label: 'Variables (pick one or more)' }, subsetField,
      choice('method', 'Clustering Method', [['ward', 'Ward\'s Method'], ['single', 'Single Linkage'], ['complete', 'Complete Linkage'], ['average', 'Average Linkage'],
        ['mcquitty', 'McQuitty\'s Method'], ['median', 'Median Linkage'], ['centroid', 'Centroid Linkage']]),
      choice('distance', 'Distance Measure', [['euc', 'Euclidean'], ['euc2', 'Squared-Euclidian'], ['city', 'Manhattan (City Block)'], ['none', 'No Transformation']]),
      check('dendro', 'Plot Dendrogram  ', true)],
    code(v, c) {
      const [dset, xmat] = clusterMatrix(v, c), m = xmat('+');
      const [dx, distlab] = { euc: [`dist(${m})`, 'euclidian'], euc2: [`dist(${m})^2`, 'squared-euclidian'], city: [`dist(${m}, method= "manhattan")`, 'city-block'], none: [m, 'untransformed'] }[v.distance];
      return lines(`${v.name} <- hclust(${dx} , method= "${v.method}")`,
        v.dendro.dendro && `plot(${v.name}, main= "Cluster Dendrogram for Solution ${v.name}", xlab= "Observation Number in Data Set ${dset}", sub="Method=${v.method}; Distance=${distlab}")`);
    } },
  hclustSummary: {
    fields: [{ k: 'h', type: 'hclust', label: 'Select One Clustering Solution' }, slider('k', 'Number of clusters:', 2, 10, 2),
      check('summary', 'Print cluster summary', true), check('plot', 'Bi-plot of clusters', true)],
    async after(v, ui) { v.xmat = (await ui.query(hclustMatrix(v.h)))?.[0]; return Boolean(v.xmat); },
    code(v) {
      const cl = `cutree(${v.h}, k = ${v.k})`;
      return lines(v.summary.summary && `summary(as.factor(${cl})) # Cluster Sizes`, v.summary.summary && `by(${v.xmat}, as.factor(${cl}), colMeans) # Cluster Centroids`,
        v.plot.plot && `biplot(princomp(${v.xmat}), xlabs = as.character(${cl}))`);
    } },
  appendHclustGroup: {
    fields: [{ k: 'h', type: 'hclust', label: 'Select One Clustering Solution' },
      { k: 'label', type: 'name', label: '  Assigned cluster label:', def: 'hclus.label' }, slider('k', '  Number of clusters:', 2, 10, 2)],
    async after(v, ui) { v.xmat = (await ui.query(hclustMatrix(v.h)))?.[0]; return Boolean(v.xmat); },
    code: (v, c) => `${c.ds}$${v.label} <- assignCluster(${v.xmat}, ${c.ds}, cutree(${v.h}, k = ${v.k}))` },

  linearRegressionModel: { ...model('RegModel'),
    fields: [{ k: 'xs', type: 'var', kind: 'numeric', multi: true, label: 'Explanatory variables (pick one or more)' },
      { k: 'y', type: 'var', kind: 'numeric', label: 'Response variable (pick one)' }, nameField('RegModel'), subsetField],
    check: v => (v.xs.includes(v.y) ? 'Response and explanatory variables must be different.' : undefined),
    code: (v, c) => lines(`${v.name} <- lm(${v.y}~${v.xs.join('+')}, data=${c.ds}${subsetArg(v)})`, `summary(${v.name})`) },
  linearModel: { ...model('LinearModel'),
    fields: [nameField('LinearModel'), formulaField(), subsetField, weightsField],
    code: (v, c) => lines(`${v.name} <- lm(${formulaOf(v)}, data=${c.ds}${subsetArg(v)}${weightsArg(v)})`, `summary(${v.name})`) },
  generalizedLinearModel: { ...model('GLM'),
    fields: [formulaField(), nameField('GLM'), subsetField, weightsField, ...familyFields],
    code: (v, c) => lines(`${v.name} <- glm(${formulaOf(v)}, family=${v.family}(${v.link}), data=${c.ds}${subsetArg(v)}${weightsArg(v)})`, `summary(${v.name})`, expCoef(v, v.name)) },
  multinomialLogitModel: { ...model('MLM'),
    fields: [nameField('MLM'), formulaField(), subsetField],
    code: (v, c) => lines(lib('nnet'), `${v.name} <- multinom(${formulaOf(v)}, data=${c.ds}${subsetArg(v)}, trace=FALSE)`, `summary(${v.name}, cor=FALSE, Wald=TRUE)`) },
  ordinalRegressionModel: { ...model('OrdRegModel'),
    fields: [nameField('OrdRegModel'), choice('type', 'Type of Model', [['logistic', 'Proportional-odds logit'], ['probit', 'Ordered probit']]), formulaField(), subsetField],
    code: (v, c) => lines(lib('MASS'), `${v.name} <- polr(${formulaOf(v)}, method="${v.type}", data=${c.ds}${subsetArg(v)}, Hess=TRUE)`, `summary(${v.name})`) },
  linearMixedModel: { ...model('LMM'),
    fields: [nameField('LMM'), choice('reml', 'Estimation Criterion', [['TRUE', 'Restricted maximum likelihood (REML)'], ['FALSE', 'Maximum likelihood (ML)']]),
      formulaField({ showBar: true }), subsetField, weightsField],
    code: (v, c) => lines(lib('lme4'), `${v.name} <- lmer(${formulaOf(v)}, data=${c.ds}${subsetArg(v)}${weightsArg(v)}, REML=${v.reml})`, `summary(${v.name})`) },
  generalizedLinearMixedModel: { ...model('GLMM'),
    fields: [formulaField({ showBar: true }), nameField('GLMM'), subsetField, weightsField, ...familyFields],
    code: (v, c) => lines(lib('lme4'), `${v.name} <- glmer(${formulaOf(v)}, family=${v.family}(${v.link}), data=${c.ds}${subsetArg(v)}${weightsArg(v)})`, `summary(${v.name})`, expCoef(v, v.name)) }
};

module.exports = tests;

  };
  __modules["vendor/rcmdr/catalog/system.js"] = function(require, module, exports, __filename, __dirname) {
// File, Edit, Tools and Help menus: they act on files, the editor or the R session
// rather than on the active data set.
const { rs } = require('../lib/rhelpers');

const editor = command => ({ vscode: command });
// The chosen CRAN mirror becomes the CRAN entry of R's repositories for the session (as the mirror
// chooser of R's own GUIs does), keeping any other repository the user already had.
const mirrorOf = value => [].concat(value || [])[0] || 'https://cloud.r-project.org';
const reposLine = mirror => `repos <- getOption("repos"); if (is.null(repos)) repos <- c(CRAN = ${rs(mirrorOf(mirror))}) else repos["CRAN"] <- ${rs(mirrorOf(mirror))}; options(repos = repos)`;
// The mirror list: the one in the settings first, then CRAN's cloud mirror, then every mirror R knows
// (downloaded from CRAN, or the copy that ships with R when offline), HTTPS ones first.
const mirrorField = {
  k: 'mirror', type: 'rlist', single: true, selectFirst: true, filterable: true, labelColumn: 2, label: 'CRAN mirror (pick one)',
  slow: 'Looking up the CRAN mirrors...', timeout: 60000,
  expr: c => `local({ old <- options(timeout = 15); on.exit(options(old)); ` +
    `m <- tryCatch(getCRANmirrors(local.only = FALSE), error = function(e) getCRANmirrors(local.only = TRUE)); ` +
    `if ("OK" %in% names(m)) m <- m[m$OK == 1, ]; m <- m[order(!grepl("^https", m$URL), m$Name), ]; ` +
    `c(paste0(${rs(c.cranMirror || 'https://cloud.r-project.org')}, "\t(current) ", ${rs(c.cranMirror || 'https://cloud.r-project.org')}), ` +
    `"https://cloud.r-project.org\t0-Cloud (automatic, recommended)", paste0(m$URL, "\t", m$Name, " [", sub(":.*", "", m$URL), "]")) })`
};
const saveMirror = (v, host) => {
  host.updateSetting?.('cranMirror', mirrorOf(v.mirror));
  if (v.flags?.keep && v.folder?.trim()) host.updateSetting?.('packageDownloads', v.folder.trim());
};
// Permanent downloads: R deletes its own download folder when the session ends, so the same package
// would be fetched again later. With "keep", tarballs go to a folder that is also an index (a tiny
// local repository) consulted before CRAN, so a package already downloaded is not downloaded again.
const keepField = { k: 'folder', type: 'text', def: c => c.packageDownloads, label: 'Download folder', when: v => v.flags.keep,
  pattern: /\S/, error: 'Enter a folder.' };
const keepFlag = ['keep', 'Keep the downloaded files in a permanent folder (reused next time; R deletes its own temporary one)', true];
const keepSetup = v => !v.flags.keep ? [] : [
  `  cache <- path.expand(${rs(v.folder.trim())}); contrib <- file.path(cache, "src", "contrib"); dir.create(contrib, recursive = TRUE, showWarnings = FALSE)`,
  '  if (file.exists(file.path(contrib, "PACKAGES"))) repos <- c(CACHE = paste0("file://", if (grepl("^[A-Za-z]:", cache)) "/", cache), repos)'];
const keepArg = v => (v.flags.keep ? ', destdir = contrib' : '');
const keepIndex = v => (v.flags.keep ? ['  try(tools::write_PACKAGES(contrib, type = "source"), silent = TRUE)'] : []);

module.exports = {
  Setwd: { ds: false, fields: [{ k: 'dir', type: 'dir', label: 'Select the working directory' }],
    code: v => `setwd(${rs(v.dir)})` },
  loadLog: editor('workbench.action.files.openFile'),
  saveLog: editor('workbench.action.files.save'),
  saveLogAs: editor('workbench.action.files.saveAs'),
  loadRmd: editor('workbench.action.files.openFile'),
  saveRmd: editor('workbench.action.files.save'),
  saveRmdAs: editor('workbench.action.files.saveAs'),
  // "Save output": what the commands printed is written to a text file (the last file is reused, as in Rcmdr).
  saveOutput: { ds: false, noForm: c => Boolean(c.outputFile),
    fields: [{ k: 'file', type: 'file', mode: 'save', def: 'RCommander.txt', label: 'Save the output as', filters: { 'Output files': ['txt'], 'All files': ['*'] } }],
    remember: (v, c, commander) => { commander.outputFile = c.outputFile || v.file; },
    code: (v, c) => `save_output(${rs(c.outputFile || v.file)})` },
  saveOutputAs: { ds: false,
    fields: [{ k: 'file', type: 'file', mode: 'save', def: 'RCommander.txt', label: 'Save the output as', filters: { 'Output files': ['txt'], 'All files': ['*'] } }],
    remember: (v, c, commander) => { commander.outputFile = v.file; },
    code: v => `save_output(${rs(v.file)})` },
  loadRnw: editor('workbench.action.files.openFile'),
  saveRnw: editor('workbench.action.files.save'),
  saveRnwAs: editor('workbench.action.files.saveAs'),
  // R Markdown and knitr documents that collect the commands (lib/report.js).
  editMarkdown: { ds: false, run: commander => commander.startDocument('rmd') },
  editKnitr: { ds: false, run: commander => commander.startDocument('rnw') },
  removeLastRmdBlock: { ds: false, run: commander => commander.removeFromDocument('rmd', 'block') },
  removeLastRmdSection: { ds: false, run: commander => commander.removeFromDocument('rmd', 'title') },
  removeLastRnwBlock: { ds: false, run: commander => commander.removeFromDocument('rnw', 'block') },
  saveWorkspace: { ds: false, code: () => 'save.image()' },
  saveWorkspaceAs: { ds: false,
    fields: [{ k: 'file', type: 'file', mode: 'save', def: 'workspace.RData', label: 'Save the R workspace as', filters: { 'R workspace': ['RData', 'rda'] } }],
    code: v => `save.image(${rs(v.file)})` },
  closeCommanderAndR: { ds: false, code: () => 'quit(save = "ask")' },
  restartCommander: editor('r.createRTerm'),

  onCut: editor('editor.action.clipboardCutAction'),
  onCopy: editor('editor.action.clipboardCopyAction'),
  onPaste: editor('editor.action.clipboardPasteAction'),
  onDelete: editor('deleteLeft'),
  onFind: editor('actions.find'),
  onSelectAll: editor('editor.action.selectAll'),
  onUndo: editor('undo'),
  onRedo: editor('redo'),
  onClear: editor('rCommanderPlay.clearTerminal'),

  loadPackages: { ds: false,
    fields: [{ k: 'pkgs', type: 'installed', label: 'Packages (pick one or more)' }],
    code: v => v.pkgs.map(p => `library(${p.match(/^[A-Za-z][A-Za-z0-9.]*$/) ? p : '`' + p + '`'})`).join('\n') },
  loadPlugins: { ds: false,
    fields: [{ k: 'pkgs', type: 'installed', filter: '^RcmdrPlugin', label: 'Plug-ins (pick one or more)' }],
    code: v => v.pkgs.map(p => `library("${p}", character.only=TRUE)`).join('\n') },
  Options: { vscode: 'workbench.action.openSettings', args: ['rCommanderPlay'] },
  // ---- R package installer (what RGui's "Packages" menu offers) ------------------------------
  // Only what is missing is downloaded. A terminal R without a configured repository waits for a
  // mirror to be chosen, which looks like a stuck download: use the mirror from the settings
  // (cloud.r-project.org by default) unless R already has a repository configured.
  installPackages: { ds: false, extraIn: 'toolsMenu', label: { en: 'Install package(s)...', es: 'Instalar paquete(s)...' },
    fields: [
      mirrorField,
      { k: 'pkgs', type: 'rlist', of: 'mirror', label: 'Packages on CRAN (pick one or more)', filterable: true, min: 0, slow: 'Fetching the package list from CRAN...', timeout: 120000,
        emptyMessage: 'Could not get the list of packages from CRAN (no connection?). You can still type package names.',
        exprFor: (mirror, c) => `local({ ${reposLine(mirror)}; ap <- available.packages(repos = repos); have <- installed.packages()[, "Version"]; pk <- sort(unique(rownames(ap))); ` +
          `paste0(pk, "\\t", ap[pk, "Version"], ifelse(pk %in% names(have), paste0("  (installed: ", have[match(pk, names(have))], ")"), "")) })` },
      { k: 'names', type: 'text', optional: true, def: '', label: 'Other package names (comma-separated)', sample: 'cli' },
      { k: 'flags', type: 'flags', label: 'Options', items: [['suggests', 'Also install suggested packages', false], ['force', 'Reinstall packages that are already installed', false], keepFlag] },
      keepField],
    check: v => (v.pkgs.length || v.names.trim() ? undefined : 'Pick or type at least one package.'),
    apply: saveMirror,
    code(v) {
      const wanted = [...new Set([...v.pkgs, ...v.names.split(/[,\s]+/).filter(Boolean)])];
      return ['local({', `  wanted <- c(${wanted.map(rs).join(', ')})`,
        v.flags.force ? '  todo <- wanted' : '  todo <- wanted[!nzchar(vapply(wanted, function(p) system.file(package = p), ""))]',
        '  if (length(todo) < length(wanted)) message("Already installed, not downloaded again: ", paste(setdiff(wanted, todo), collapse = ", "))',
        '  if (!length(todo)) return(invisible(NULL))', `  ${reposLine(v.mirror)}`, ...keepSetup(v), '  options(timeout = max(600, getOption("timeout")))',
        `  install.packages(todo, repos = repos${v.flags.suggests ? ', dependencies = TRUE' : ''}${keepArg(v)})`, ...keepIndex(v), '})'].join('\n');
    } },
  updatePackages: { ds: false, extraIn: 'toolsMenu', label: { en: 'Update packages...', es: 'Actualizar paquetes...' },
    fields: [
      mirrorField,
      { k: 'pkgs', type: 'rlist', of: 'mirror', label: 'Packages with a newer version (pick the ones to update)', filterable: true, selectAll: true,
        slow: 'Looking for updates on CRAN...', timeout: 120000, emptyMessage: 'All the packages are up to date.',
        exprFor: mirror => `local({ ${reposLine(mirror)}; old <- old.packages(repos = repos, checkBuilt = TRUE); ` +
          `if (is.null(old)) character() else paste0(rownames(old), "\\t", old[, "Installed"], " -> ", old[, "ReposVer"]) })` },
      { k: 'flags', type: 'flags', label: 'Options', items: [keepFlag] }, keepField],
    apply: saveMirror,
    code: v => ['local({', `  ${reposLine(v.mirror)}`, ...keepSetup(v), '  options(timeout = max(600, getOption("timeout")))',
      `  install.packages(c(${v.pkgs.map(rs).join(', ')}), repos = repos${keepArg(v)})`, ...keepIndex(v), '})'].join('\n') },
  installLocalPackages: { ds: false, extraIn: 'toolsMenu', label: { en: 'Install package(s) from local files...', es: 'Instalar paquete(s) desde archivos locales...' },
    fields: [{ k: 'file', type: 'file', mode: 'open', label: 'Select the package archive', filters: { 'Package archives': ['gz', 'tgz', 'zip'], 'All files': ['*'] } }],
    code: v => `install.packages(${rs(v.file)}, repos = NULL, type = ${/\.(zip|tgz)$/i.test(v.file) ? '"binary"' : '"source"'})` },
  setCranMirror: { ds: false, extraIn: 'toolsMenu', label: { en: 'Set CRAN mirror...', es: 'Elegir mirror de CRAN...' },
    fields: [mirrorField],
    apply: saveMirror,
    code: v => `options(repos = c(CRAN = ${rs(mirrorOf(v.mirror))}))\ngetOption("repos")` },
  listInstalledPackages: { ds: false, extraIn: 'toolsMenu', label: { en: 'Installed packages...', es: 'Paquetes instalados...' },
    code: () => 'View(as.data.frame(installed.packages()[, c("Package", "Version", "Priority", "LibPath")], row.names = FALSE), title = "Installed packages")' },
  interruptR: { vscode: 'rCommanderPlay.interruptR', extraIn: 'toolsMenu', label: { en: 'Interrupt R', es: 'Interrumpir R' } },

  helpCommander: { ds: false, code: () => 'help(package = "Rcmdr")' },
  browseManual: { ds: false, url: 'https://socialsciences.mcmaster.ca/jfox/Misc/Rcmdr/Getting-Started-with-the-Rcmdr.pdf' },
  browseEnglishManual: { ds: false, url: 'https://socialsciences.mcmaster.ca/jfox/Misc/Rcmdr/Getting-Started-with-the-Rcmdr.pdf' },
  browseRcmdrWebsite: { ds: false, url: 'https://www.rcommander.com' },
  helpAboutCommander: { ds: false, code: () => 'print(utils::packageDescription("Rcmdr")[c("Package", "Version", "Title", "Author", "Maintainer")])' },
  browseRcmdrHexSticker: { ds: false, code: () => 'browseURL(system.file("etc", "Rcmdr-hex.pdf", package = "Rcmdr"))' },
  startHelp: { ds: false, code: () => 'help.start()' },
  browseRWebsite: { ds: false, url: 'https://www.r-project.org' },
  browseRMarkdown: { ds: false, url: 'https://rmarkdown.rstudio.com' }
};

  };
  __modules["vendor/rcmdr/catalog/teachstat-data.js"] = function(require, module, exports, __filename, __dirname) {
// Data-management commands that the RcmdrPlugin.TeachStat plug-in redefines in its own "Data" menu.
const { rs, rc, S, splitList } = require('../lib/rhelpers');
const { numVars, anyVar } = require('./common');
const base = require('./data');

const lines = (...parts) => parts.flat().filter(Boolean).join('\n');
// Names of the new variables: the same as the old ones, or a prefix (a single variable takes the name as it is).
const newName = (v, old) => (!v.prefix.trim() || v.prefix.trim() === '<same as variables>' || v.prefix.trim() === '<same as original>' ? old : `${v.prefix.trim()}${v.vars.length === 1 ? '' : old}`);
const within = (c, body) => `${c.ds} <- within(${c.ds}, {\n${body}\n})`;
const quoted = names => names.map(n => `'${n}'`).join(',');

module.exports = {
  // Rcmdr's own editor window has no counterpart here: the data are typed in the dialog.
  newDataSet2: base.newDataSet,
  variablesandtypesDataSet: { code: (v, c) => `listTypesVariables("${c.ds}")` },

  // TeachStat lists the variables by type and converts the selected ones with its Nominal/Ordinal/Numeric buttons.
  ConvertVariables: {
    fields: [{ k: 'n', type: 'note', heading: true, label: 'Select one or more variables to modify their type:' },
      { k: 'nominal', type: 'var', kind: 'nominal', multi: true, min: 0, label: 'Nominal variables' },
      { k: 'ordinal', type: 'var', kind: 'ordinal', multi: true, min: 0, label: 'Ordinal variables' },
      { k: 'numeric', type: 'var', kind: 'numeric', multi: true, min: 0, label: 'Numeric variables' },
      { k: 'other', type: 'var', kind: 'other', multi: true, min: 0, label: 'Other variables' },
      { k: 'to', type: 'choice', buttons: true, label: 'Convert selected variables to: ', choices: [['nominal', 'Nominal'], ['ordinal', 'Ordinal'], ['numeric', 'Numeric']] }],
    check: v => (![...v.nominal, ...v.ordinal, ...v.numeric, ...v.other].length ? 'You must select one or more variables.' : undefined),
    code(v, c) {
      const all = [...v.nominal, ...v.ordinal, ...v.numeric, ...v.other];
      const line = name => (v.to === 'nominal' ? (v.ordinal.includes(name) ? `\n  class(${name}) <- "factor"` : `\n  ${name} <- as.factor(${name})`)
        : v.to === 'ordinal' ? `\n  ${name} <- as.ordered(${name})`
          : ['factor', 'ordered'].includes(c.kindOf(name)) ? `\n  ${name} <- as.numeric(levels(${name}))[${name}]` : `\n  ${name} <- as.numeric(${name})`);
      return `${c.ds} <- within(${c.ds}, {${all.map(line).join('')}\n})`;
    }
  },

  numericToFactor2: {
    fields: [numVars('vars', 'Variables (pick one or more)'),
      { k: 'levels', type: 'choice', label: 'Factor Levels', choices: [['names', 'Supply level names'], ['numbers', 'Use numbers']] },
      { k: 'prefix', type: 'text', label: 'New variable name or prefix for multiple variables:  ', def: '<same as variables>' },
      { k: 'flags', type: 'flags', label: '', items: [['ordered', 'Make ordered factor', false]] }],
    // "Level Names for ...": one name per value (once for all when they share their values).
    async after(v, ui) {
      v.names = {};
      if (v.levels !== 'names') return true;
      const valuesOf = {};
      for (const n of v.vars) valuesOf[n] = (await ui.query(`as.character(sort(unique(${ui.ctx.dv(n)})))`)) || [];
      const same = v.vars.length === 1 || v.vars.every(n => JSON.stringify(valuesOf[n]) === JSON.stringify(valuesOf[v.vars[0]]));
      for (const n of same ? [v.vars[0]] : v.vars) {
        const names = [];
        for (const value of valuesOf[n]) {
          const text = await ui.text({ label: `${ui.t('Level Names for')} ${same && v.vars.length > 1 ? 'Factors' : n} — ${ui.t('Numeric value')} ${value}: ${ui.t('Level name')}`, def: '',
            validate: x => x.trim() ? undefined : ui.t('A value is required.') });
          if (text === undefined) return false;
          names.push(text.trim());
        }
        for (const m of same ? v.vars : [n]) v.names[m] = names;
      }
      return true;
    },
    code(v, c) {
      const ordered = v.flags.ordered;
      return within(c, v.vars.map(n => `  ${newName(v, n)} <- ` + (v.levels === 'names'
        ? `factor(${n}, labels=c(${quoted(v.names[n])})${ordered ? ', ordered=TRUE' : ''})` : `as.${ordered ? 'ordered' : 'factor'}(${n})`)).join('\n'));
    }
  },

  binVariable2: {
    fields: [{ k: 'x', type: 'var', kind: 'numeric', label: 'Variable to bin (pick one)' },
      { k: 'name', type: 'name', label: 'New variable name', def: 'variable' },
      { k: 'bins', type: 'num', int: true, min: 2, max: 20, def: '3', label: 'Number of bins:' },
      { k: 'labels', type: 'choice', label: 'Level Names', choices: [['specify', 'Specify names'], ['numbers', 'Numbers'], ['ranges', 'Ranges'], ['midpoints', 'Ranges midpoints']] },
      { k: 'binNames', type: 'text', label: 'Bin Names (comma-separated)', optional: true, when: v => v.labels === 'specify' },
      { k: 'method', type: 'choice', label: 'Binning Method', choices: [['intervals', 'Equal-width bins'], ['proportions', 'Equal-count bins'], ['natural', 'Natural breaks\n(from K-means clustering)']] }],
    // "Bin Names": a name for each bin, 1 to n by default.
    async after(v, ui) {
      if (v.labels !== 'specify') return true;
      const typed = splitList(String(v.binNames || ''));
      if (typed.length === Number(v.bins)) {
        v.names = typed;
      } else {
        v.names = [];
        for (let i = 1; i <= Number(v.bins); i++) {
          const text = await ui.text({ label: `${ui.t('Bin Names')} — ${ui.t('Bin')} ${i}: ${ui.t('Name')}`, def: typed[i - 1] || String(i) });
          if (text === undefined) return false;
          v.names.push(text.trim());
        }
      }
      if (new Set(v.names).size !== v.names.length) { await ui.vscode.window.showWarningMessage(ui.t('Level names must be unique.')); return false; }
      return true;
    },
    code(v, c) {
      const target = `${c.ds}$${v.name}`;
      const labels = v.labels === 'numbers' ? 'FALSE' : v.labels === 'specify' ? `c(${quoted(v.names)})` : 'NULL';
      return lines(`${target} <- as.ordered(with(${c.ds}, binVariable(${v.x}, bins=${v.bins}, method='${v.method}', labels=${labels})))`,
        v.labels === 'midpoints' && [`levels(${target})<-local({`, ` \t.le <- read.table(text=gsub("[^-.0-9]", " ", levels(${target})), stringsAsFactors=TRUE)`, ' \tif(is.factor(.le$V1)){',
          // Two fixes to TeachStat's code, written for R < 4.0: read.table() must give factors, and the minimum is
          // the one of the original variable (TeachStat takes it from the new ordered factor, which fails).
          `\t\tlevels(.le$V1)[1] <- min(${c.ds}$${v.x})`, '\t\t.le$V1 <- as.numeric(levels(.le$V1)[.le$V1])', ' \t}', ' \twith(.le,(V1+V2)/2)', '})', `${target} <- as.numeric(levels(${target}))[${target}]`].join('\n'));
    }
  },

  reorderFactors: {
    fields: [{ k: 'vars', type: 'var', kind: 'factor', multi: true, label: 'Factor (pick one or more)' },
      { k: 'prefix', type: 'text', label: 'New variable name or prefix for multiple variables:  ', def: '<same as original>' },
      { k: 'flags', type: 'flags', label: '', items: [['ordered', 'Make ordered factor', false]] }],
    async after(v, ui) {
      v.orders = {};
      for (const n of v.vars) {
        const levels = (await ui.query(`levels(as.factor(${ui.ctx.dv(n)}))`)) || [];
        const text = await ui.text({ label: `${ui.t('Reorder Levels for')} ${n}: ${ui.t('New order')} (${levels.join(', ')})`, def: levels.join(', '),
          validate: s => splitList(s.replace(/\s*,\s*/g, ',')).length ? undefined : ui.t('A value is required.') });
        if (text === undefined) return false;
        v.orders[n] = text.split(',').map(s => s.trim()).filter(Boolean);
      }
      return true;
    },
    code: (v, c) => within(c, v.vars.map(n => `  ${S(newName(v, n))} <- factor(${S(n)}, levels=c(${quoted(v.orders[n])})${v.flags.ordered ? ', ordered=TRUE' : ''})`).join('\n'))
  }
};

  };
  __modules["vendor/rcmdr/catalog/teachstat-index.js"] = function(require, module, exports, __filename, __dirname) {
// "Index Numbers" menu of the RcmdrPlugin.TeachStat plug-in (functions Sindex, ComplexIN, priceIndexNum, Deflat).
const { rs, rc, S, splitList } = require('../lib/rhelpers');
const { numVar, numVars } = require('./common');

const lines = (...parts) => parts.flat().filter(Boolean).join('\n');
const first = value => [].concat(value || [])[0];
// The base is one of the values of the base variable (a year, a period...), listed from the data.
const baseLevels = (of, label) => ({ k: 'base', type: 'rlist', of, single: true, selectFirst: true, label, compact: true,
  exprFor: (x, c) => `as.character(unique(${c.ds}$${S(x)}))` });
const baseVariable = { k: 'basevar', type: 'var', kind: 'factor', compact: true, label: 'Base variable (pick one)' };
// make.names() of R, for the default variable name index_<base>.
const makeName = s => (/^[A-Za-z.]/.test(s) ? s : `X${s}`).replace(/[^A-Za-z0-9._]/g, '.');
const addToFrame = [
  { k: 'flags', type: 'flags', label: '', items: [['add', 'Add to data frame', false]] },
  { k: 'name', type: 'name', label: 'Variable name:', def: (c, v) => `index_${makeName(String(first(v.base) || ''))}`, when: v => v.flags.add }];

// Sindex(data, base variable, value variable, base)*100, optionally saved as a variable of the data set.
const simpleIndex = (valueLabel, baseLabel) => ({
  fields: [numVar('value', valueLabel, { compact: true }), { ...baseVariable, exclude: ['value'] }, baseLevels('basevar', baseLabel), ...addToFrame],
  code: (v, c) => lines('local({', `  .Sindex <- Sindex(${c.ds}, "${v.basevar}", "${v.value}", "${first(v.base)}")*100`, '  print(.Sindex)',
    v.flags.add && `  ${c.ds}$${S(v.name)} <<- drop(as.matrix(.Sindex))`, '})')
});

module.exports = {
  Sindexnumbers: simpleIndex('Value variable (pick one)', 'Base (pick one)'),
  BCindexnumbers: simpleIndex('Index variable (pick one)', 'New base (pick one)'),
  Cindexnumbers: {
    fields: [numVars('xs', 'Variables (pick one or more)'),
      { k: 'means', type: 'flags', label: 'Aggregation Method', items: [['arithmetic', 'Arithmetic', false], ['geometric', 'Geometric', false], ['harmonic', 'Harmonic', false]] }],
    check: v => (Object.values(v.means).some(Boolean) ? undefined : 'No aggregation method selected.'),
    code: (v, c) => `ComplexIN(${c.ds}[,${v.xs.length === 1 ? rs(v.xs[0]) : rc(v.xs)}, drop=FALSE], means=c(${Object.keys(v.means).filter(k => v.means[k]).map(rs).join(', ')}))`
  },
  Pindexnumbers: {
    fields: [{ ...baseVariable }, baseLevels('basevar', 'Base (pick one)'),
      { k: 'prod', type: 'var', kind: 'factor', compact: true, exclude: ['basevar'], label: 'Product variable (pick one)' },
      numVar('price', 'Price variable (pick one)', { compact: true }), numVar('qty', 'Quantity variable (pick one)', { exclude: ['price'], compact: true }),
      { k: 'methods', type: 'flags', label: 'Aggregation Method', items: [['laspeyres', 'Laspeyres', true], ['paasche', 'Paasche', false], ['fisher', 'Fisher', false], ['other', 'Other:', false]] },
      { k: 'other', type: 'text', def: '', label: '', prompt: 'Other:', pattern: /^[\w.,\s]*$/, error: 'Enter names separated by commas.', sample: 'walsh', when: v => v.methods.other },
      { k: 'flags', type: 'flags', label: 'Save as a new data frame:', items: [['save', 'Save as a new data frame:', false]] },
      { k: 'name', type: 'name', label: 'name:', def: 'PriceIndex', when: v => v.flags.save }],
    // As TeachStat, the new data frame is also saved to a file.
    async after(v, ui) {
      if (!v.flags.save) return true;
      v.file = await ui.file({ mode: 'save', filters: { 'R Data Files': ['RData', 'rda', 'Rda', 'RDA'], 'All Files': ['*'] }, def: `${v.name}.RData` }, ui.t('Save as a new data frame:'));
      return Boolean(v.file);
    },
    check: v => (!Object.values(v.methods).some(Boolean) ? 'No aggregation method selected.' : v.methods.other && !splitList(v.other).length && Object.values(v.methods).filter(Boolean).length === 1 ? 'No other aggregation method was selected.' : undefined),
    activeDataset: v => (v.flags.save ? v.name : undefined),
    code(v, c) {
      const methods = [...['laspeyres', 'paasche', 'fisher'].filter(k => v.methods[k]), ...(v.methods.other ? splitList(v.other) : [])];
      return lines('local({', `  .df <- priceIndexNum (${c.ds}, prodID ="${v.prod}", pervar ="${v.basevar}", pvar ="${v.price}", qvar ="${v.qty}", base="${first(v.base)}", indexMethod =c(${methods.map(rs).join(', ')}))`,
        '  .df[,-1] <- .df[,-1]*100', '  print(.df)', v.flags.save && `  ${v.name} <<- .df`, v.flags.save && `  save("${v.name}",file="${String(v.file).replace(/\.RData\.RData$/, '.RData')}")`, '})');
    }
  },
  Deflation: {
    fields: [numVar('value', 'Current value (pick one)', { compact: true }), numVar('deflator', 'Deflator (pick one)', { exclude: ['value'], compact: true }), { ...baseVariable, exclude: ['value', 'deflator'] }, baseLevels('basevar', 'Base (pick one)'), ...addToFrame],
    code: (v, c) => lines('local({', `  .Deflator <- Deflat(${c.ds}, "${v.basevar}", "${v.value}", "${v.deflator}", "${first(v.base)}")`, '  print(.Deflator)',
      v.flags.add && `  ${c.ds}$${S(v.name)} <<- drop(as.matrix(.Deflator))`, '})')
  }
};

  };
  __modules["vendor/rcmdr/catalog/teachstat-inference.js"] = function(require, module, exports, __filename, __dirname) {
// "Statistical Inference" menu of the RcmdrPlugin.TeachStat plug-in: confidence intervals and hypothesis tests.
// The code is what its dialogs generate: a call to the plug-in's test functions (MKV.test, VUM.test, VKM.test,
// DMKV.test, Cprop.test...) followed by cat() lines that print the report. The texts of those lines are written in
// the current language when the code is generated, as the plug-in does with gettext, so t() is used for each.
const { rs, S } = require('../lib/rhelpers');
const { t } = require('../lib/i18n');
const { numVar, factor, groups } = require('./common');

const lines = (...parts) => parts.flat().filter(Boolean).join('\n');
const fixedAlt = [['two.sided', 'Two-sided'], ['less', 'Left-sided'], ['greater', 'Right-sided']];

// ---- fields shared by many dialogs ----------------------------------------------------------------------------
const intervalType = { k: 'type', type: 'choice', label: 'Interval type', choices: fixedAlt };
const confidence = { k: 'conf', type: 'num', min: 0, max: 1, def: '0.95', label: 'Confidence level:' };
// Each test words its alternatives ("Population mean != mu0", ...), as TeachStat does.
const alternative = (notEqual, less, greater) => ({ k: 'alt', type: 'choice', label: 'Alternative hypothesis', choices: [['two.sided', notEqual], ['less', less], ['greater', greater]] });
const knownValue = (k, label, when, extra = {}) => ({ k, type: 'num', label, def: '1', when, ...extra });

// Level pickers need the factor first: the levels come from R once a factor is chosen.
const groupLevels = (factorKey, ds) => ({
  g1: { k: 'level1', type: 'rlist', of: factorKey, single: true, selectFirst: true, compact: true, label: 'Group 1', exprFor: (g, c) => `levels(as.factor(${c.ds}$${S(g)}))` },
  g2: { k: 'level2', type: 'rlist', of: factorKey, single: true, compact: true, label: 'Group 2', exprFor: (g, c) => `levels(as.factor(${c.ds}$${S(g)}))` }
});
const pickedLevel = value => [].concat(value || [])[0];

// ---- report pieces ---------------------------------------------------------------------------------------------
const dashes = title => '- '.repeat(Math.floor((title.length + 4) / 2));
const typeText = type => t(fixedAlt.find(([k]) => k === type)[1]);

function intervalReport({ command, title, variableLine, extraLines = [], estimate = 'one' }) {
  const heading = `\\n${title}\\n`;
  const estimateLine = estimate === 'two'
    ? `cat("${t('Sample estimates')}:",names(aux$estimate)[1],as.numeric(aux$estimate)[1],",", names(aux$estimate)[2],as.numeric(aux$estimate)[2],"\\n")`
    : `cat("${t('Sample estimate')}:",names(aux$estimate),as.numeric(aux$estimate),"\\n")`;
  return (v, extra) => lines('local({', ...command, 'aux2<-as.vector(aux[["conf.int"]]) ', `cat("${heading}")`, `cat("${dashes(title)}\\n")`,
    `cat("${t('Interval type')}: ${typeText(v.type)}\\n")`, `cat("${t('Confidence level')}: ${Number(v.conf) * 100}%\\n")`, ...variableLine, ...extraLines, estimateLine,
    `cat("${t('Interval')}: (",aux2[1],",",aux2[2],")\\n")`, '})');
}

const pValue = () => ['if(aux$p.value>0.05){cat("' + t('p-value') + ':",format.pval(aux$p.value),"\\n")}',
  '    if(aux$p.value>=0.025 && aux$p.value<=0.05){cat("' + t('p-value') + ':",format.pval(aux$p.value),"*\\n")}',
  '    if(aux$p.value>=0.0001 && aux$p.value<=0.025){cat("' + t('p-value') + ':",format.pval(aux$p.value),"**\\n")}',
  '    if(aux$p.value>=0 && aux$p.value<=0.0001){cat("' + t('p-value') + ':",format.pval(aux$p.value),"***\\n")}'];

// The distribution line differs between tests: the z statistic is N(0,1), the others carry their degrees of freedom.
const distributions = {
  zOrDf: () => lines('if(names(aux$statistic)=="z"){', `cat("${t('Distribution')}:","N(0,1)\\n")`, '} else {',
    `cat("${t('Distribution')}:",names(aux$statistic),"${t('with')}",as.numeric(aux$parameter),"${t('degrees of freedom')}\\n")`, '}'),
  zOrDfIndependent: () => lines(`if(names(aux$statistic)=="z"){cat("${t('Distribution')}:","Normal(0,1)\\n")}`,
    `                      else {cat("${t('Distribution')}:",names(aux$statistic),"${t('with')}",as.numeric(aux$parameter),"${t('degrees of freedom')}\\n")}`),
  df: () => `cat("${t('Distribution')}:",names(aux$statistic),"${t('with')}",as.numeric(aux$parameter),"${t('degrees of freedom')}\\n")`,
  df1: () => `cat("${t('Distribution')}:",names(aux$statistic),"${t('with')}",as.numeric(aux$parameter[1]),"${t('degrees of freedom')}\\n")`,
  df2: () => `cat("${t('Distribution')}:",names(aux$statistic),"${t('with')}",as.numeric(aux$parameter[1]),"${t('and')}", as.numeric(aux$parameter[2]),"${t('degrees of freedom')}\\n")`,
  normal: () => `cat("${t('Distribution')}:","Normal(0,1)\\n")`
};

function testReport({ command, title, variableLine, distribution, hAlt, estimate = 'one' }) {
  const heading = `\\n${title}\\n`;
  const underline = dashes(title);
  const estimateLine = estimate === 'two'
    ? `cat("${t('Sample estimates')}:",names(aux$estimate)[1],as.numeric(aux$estimate)[1],",", names(aux$estimate)[2],as.numeric(aux$estimate)[2],"\\n")`
    : `cat("${t('Sample estimate')}:",names(aux$estimate),as.numeric(aux$estimate),"\\n")`;
  return v => lines('local({', ...command(v), `cat("${heading}${underline}\\n${variableLine(v)}")`, distribution(v),
    `cat("${t('Test statistics value')}:",as.numeric(aux$statistic),"\\n")`, ...pValue(), `cat("${t('Alternative hypothesis')}:","${hAlt(v)}","\\n")`, estimateLine, '})');
}

const altText = (v, less, greater, notEqual) => (v.alt === 'less' ? less : v.alt === 'greater' ? greater : notEqual);
const altQuoted = v => rs(v.alt);

// ---- confidence intervals -------------------------------------------------------------------------------------------
const knownVariance = { k: 'variance', type: 'choice', label: 'Variance', choices: [['known', 'Known'], ['unknown', 'Unknown']], def: 'unknown' };
const unknownKnownMean = { k: 'mean', type: 'choice', label: 'Mean', choices: [['known', 'Known'], ['unknown', 'Unknown']], def: 'unknown' };
const variancesChoice = { k: 'variances', type: 'choice', label: 'Variances', def: 'equal', choices: [['known', 'Known'], ['equal', 'Unknown and equal'], ['unequal', 'Unknown and unequal']] };
const sigma = (k, label, when, prompt) => knownValue(k, label, when, { positive: true, def: '', ...(prompt && { prompt }) });

const ci = {
  intervaloConfianzaMedia: { fields: [numVar('x', 'Variable (pick one)', { compact: true }), knownVariance, sigma('s2', '', v => v.variance === 'known', 'Known variance value'), intervalType, confidence],
    code: (v, c) => {
      const x = `${c.ds}$${S(v.x)}`;
      const known = v.variance === 'known';
      return intervalReport({
        command: [known ? `aux<-MKV.test(${x}, sd=${Math.sqrt(Number(v.s2))}, conf.level=${v.conf}, alternative='${v.type}')` : `aux<-t.test(${x}, conf.level=${v.conf}, alternative='${v.type}')`],
        title: known ? `${t('Confidence Interval for the mean with known variance =')} ${Number(v.s2)}` : t('Confidence Interval for the mean with unknown variance'),
        variableLine: [`cat("${t('Variable')}: ${v.x}\\n")`] })(v);
    } },
  intervaloConfianzaVarianza: { fields: [numVar('x', 'Variable (pick one)', { compact: true }), unknownKnownMean, knownValue('mu', '', v => v.mean === 'known', { def: '', prompt: 'Known mean value', pattern: undefined }), intervalType, confidence],
    code: (v, c) => {
      const x = `${c.ds}$${S(v.x)}`;
      const known = v.mean === 'known';
      return intervalReport({
        command: [known ? `aux<-VKM.test(${x}, mu=${Number(v.mu)}, conf.level=${v.conf}, alternative='${v.type}')` : `aux<-VUM.test(${x}, conf.level=${v.conf}, alternative='${v.type}')`],
        title: known ? `${t('Confidence Interval for the variance with known mean =')} ${Number(v.mu)}` : t('Confidence Interval for the variance with unknown mean'),
        variableLine: [`cat("${t('Variable')}: ${v.x}\\n")`] })(v);
    } },
  intervaloConfianzaMediasIndependientes: (() => { const lv = groupLevels('g'); return { fields: [numVar('x', 'Variable (pick one)', { compact: true }), factor('g', 'Groups (pick one)', { compact: true }), lv.g1, lv.g2, variancesChoice,
      sigma('s1', '   Sigma^2_1', v => v.variances === 'known'), sigma('s2', '   Sigma^2_2', v => v.variances === 'known'), intervalType, confidence],
    check: v => (pickedLevel(v.level1) === pickedLevel(v.level2) ? 'Group 1 and Group 2 must not coincide' : undefined),
    code: (v, c) => {
      const [l1, l2] = [pickedLevel(v.level1), pickedLevel(v.level2)];
      const subsets = [`var1<-subset(${c.ds}, ${S(v.g)}=="${l1}", select=${S(v.x)})`, `var2<-subset(${c.ds}, ${S(v.g)}=="${l2}", select=${S(v.x)})`];
      const body = v.variances === 'known'
        ? [`aux<- DMKV.test(var1, var2, sdx=${Math.sqrt(Number(v.s1))}, sdy=${Math.sqrt(Number(v.s2))}, conf.level=${v.conf}, alternative='${v.type}')`]
        : v.variances === 'equal' ? [`aux<- t.test(var1, var2, var.equal = TRUE, conf.level=${v.conf}, alternative='${v.type}')`]
          : [`aux<- t.test(var1, var2, conf.level=${v.conf}, alternative='${v.type}')`];
      const title = v.variances === 'known' ? `${t('Confidence Interval for the mean difference of two independent samples with known variances')} (Sigma^2_1= ${Number(v.s1)}, Sigma^2_2= ${Number(v.s2)})`
        : v.variances === 'equal' ? t('Confidence Interval for the mean difference of two independent samples with unknown and equal variances')
          : t('Confidence Interval for the mean difference of two independent samples with unknown and unequal variances');
      return intervalReport({ command: [...subsets, ...body], title, estimate: 'two',
        variableLine: [`cat("${t('Variable')}: ${v.x}\\n")`, `cat("${t('Groups')}: ${v.g} [${l1} vs. ${l2}]\\n")`] })(v);
    } }; })(),
  intervaloConfianzaMediasPareadas: { fields: [numVar('x', 'First variable (pick one)', { compact: true }), numVar('y', 'Second variable (pick one)', { exclude: ['x'], compact: true }), intervalType, confidence],
    code: (v, c) => intervalReport({ command: [`aux<-t.test(${c.ds}$${S(v.x)}, ${c.ds}$${S(v.y)}, paired = TRUE, conf.level=${v.conf}, alternative='${v.type}')`],
      title: t('Confidence Interval for the mean difference of two paired samples'), variableLine: [`cat("${t('Variable')}: ${v.x} vs. ${v.y}\\n")`] })(v) },
  intervaloConfianza2Varianzas: (() => { const lv = groupLevels('g'); return { fields: [numVar('x', 'Variable (pick one)', { compact: true }), factor('g', 'Groups (pick one)', { compact: true }), lv.g1, lv.g2, intervalType, confidence],
    check: v => (pickedLevel(v.level1) === pickedLevel(v.level2) ? 'Group 1 and Group 2 must not coincide' : undefined),
    code: (v, c) => {
      const [l1, l2] = [pickedLevel(v.level1), pickedLevel(v.level2)];
      return intervalReport({ command: [`var1<-subset(${c.ds},${S(v.g)}=="${l1}", select=${S(v.x)})`, `var2<-subset(${c.ds},${S(v.g)}=="${l2}", select=${S(v.x)})`,
        `aux<- var.test(var1[,1], var2[,1], conf.level=${v.conf}, alternative='${v.type}')`], title: `${t('Confidence Interval for the ratio of two variances')} `,
      variableLine: [`cat("${t('Variable')}: ${v.x}\\n")`, `cat("${t('Groups')}: ${v.g} [${l1} vs. ${l2}]\\n")`] })(v);
    } }; })()
};

// ---- proportions ---------------------------------------------------------------------------------------------------
// Either a variable and the level that counts as a success, or the counts typed in.
const countField = (k, label) => ({ k, type: 'text', optional: true, def: '', label, pattern: /^\s*\d*\s*$/, error: 'Enter a whole number.', sample: '12', sampleOnlyB: true });
const proportionSource = (variableLabel = 'Variable (pick one)') => [
  { k: 'x', type: 'var', kind: 'factor', optional: true, label: variableLabel },
  { k: 'level', type: 'rlist', of: 'x', single: true, selectFirst: true, label: 'Proportion for the level (pick one)', exprFor: (x, c) => `levels(as.factor(${c.ds}$${S(x)}))` },
  countField('succ', 'No. successes'), countField('fail', 'No. failures')];
const proportionCheck = v => {
  const typed = v.succ.trim() !== '' || v.fail.trim() !== '';
  if (!v.x && !typed) return 'A variable or successes number and failures number must be selected';
  if (typed && (v.succ.trim() === '' || v.fail.trim() === '')) return 'Successes number and failures number must be provided';
  if (typed && (Number(v.succ) === 0 || Number(v.fail) === 0)) return 'There must be at least 1 success and 1 failure';
  return undefined;
};
const levelsLines = (varName, quotedLevel, many) => [`levelsaux<-levels(${varName})`, `levelsaux<-levelsaux[levelsaux!=${quotedLevel}]`];

ci.intervaloConfianzaProporcion = { fields: [...proportionSource(), intervalType, confidence],
  check: proportionCheck,
  code: (v, c) => {
    const heading = t('Confidence Interval for a proportion');
    if (v.x && !(v.succ.trim() || v.fail.trim())) {
      const x = `${c.ds}$${S(v.x)}`, level = rs(pickedLevel(v.level));
      const other = '", levelsaux,"';
      return intervalReport({ command: [`exitos<-sum(${x} == ${level},na.rm = TRUE)`, `total<-length(${x})`, `aux<- Cprop.test(ex=exitos, nx=total, conf.level=${v.conf}, alternative='${v.type}')`, ...levelsLines(x, level)],
        title: heading, variableLine: [`cat("${t('Variable')}: ${v.x} [${pickedLevel(v.level)} vs.", levelsaux,"] --> ${t('No. successes')} = ",exitos," -- ${t('No. attempts')} =", total,"\\n")`] })(v);
    }
    const s = Number(v.succ), n = s + Number(v.fail);
    return intervalReport({ command: [`aux<- Cprop.test(ex=${s}, nx=${n}, conf.level=${v.conf}, alternative='${v.type}')`], title: heading,
      variableLine: [`cat("${t('Sample')}: ${t('No. successes')} = ${s} -- ${t('No. attempts')} = ${n}\\n")`] })(v);
  } };

ci.intervaloConfianzaDiferenciaProporciones = (() => {
  const lv = groupLevels('g');
  return { fields: [factor('g', 'Groups (pick one)', { compact: true }), lv.g1, lv.g2, { k: 'x', type: 'var', kind: 'factor', optional: true, exclude: ['g'], label: 'Variable' },
    { k: 'success', type: 'rlist', of: 'x', single: true, selectFirst: true, label: 'Success', exprFor: (x, c) => `levels(as.factor(${c.ds}$${S(x)}))` },
    countField('s1', 'No. successes'), countField('f1', 'No. failures'), countField('s2', 'No. successes'), countField('f2', 'No. failures'), intervalType, confidence],
  check: v => {
    const typed = [v.s1, v.f1, v.s2, v.f2].some(x => x.trim() !== '');
    if (!typed) return v.g && v.x && pickedLevel(v.level1) !== pickedLevel(v.level2) ? undefined : 'Group 1, Group 2 and Success must be selected';
    if ([v.s1, v.f1, v.s2, v.f2].some(x => x.trim() === '')) return 'Successes number and failures number must be provided';
    return undefined;
  },
  code: (v, c) => {
    const heading = t('Confidence interval for difference of proportions');
    if (v.g && v.x && ![v.s1, v.f1, v.s2, v.f2].some(x => x.trim())) {
      const g = `${c.ds}$${S(v.g)}`, x = `${c.ds}$${S(v.x)}`, [l1, l2] = [rs(pickedLevel(v.level1)), rs(pickedLevel(v.level2))], ok = rs(pickedLevel(v.success));
      return intervalReport({ estimate: 'two', title: heading,
        command: [`exitos<-sum(${g} == ${l1} & ${x}==${ok},na.rm = TRUE)`, `total<-sum(${g} == ${l1},na.rm = TRUE)`, `exitos2<-sum(${g} == ${l2} & ${x}==${ok},na.rm = TRUE)`, `total2<-sum(${g} == ${l2},na.rm = TRUE)`,
          `aux<- Cprop.test(ex=exitos, nx=total,ey=exitos2,ny=total2, conf.level=${v.conf}, alternative='${v.type}')`, ...levelsLines(x, ok)],
        variableLine: [`cat("${t('Variable')}: ${v.x} [${pickedLevel(v.success)} vs. ", levelsaux, "]\\n")`,
          `cat("${t('Group 1')}: ${v.g} [ ${pickedLevel(v.level1)} ] --> ${t('No. successes')} = ",exitos," -- ${t('No. attempts')} =", total,"\\n")`,
          `cat("${t('Group 2')}: ","${v.g} [ ${pickedLevel(v.level2)} ] --> ${t('No. successes')} = ",exitos2," -- ${t('No. attempts')} =", total2,"\\n")`] })(v);
    }
    const [s1, s2] = [Number(v.s1), Number(v.s2)], [n1, n2] = [s1 + Number(v.f1), s2 + Number(v.f2)];
    return intervalReport({ estimate: 'two', title: heading, command: [`aux<- Cprop.test(ex=${s1}, nx=${n1}, ey=${s2}, ny=${n2}, conf.level=${v.conf}, alternative='${v.type}')`],
      variableLine: [`cat("${t('Sample 1')}: ${t('No. successes')} = ${s1} -- ${t('No. attempts')} = ${n1}\\n")`, `cat("${t('Sample 2')}: ${t('No. successes')} = ${s2} -- ${t('No. attempts')} = ${n2}\\n")`] })(v);
  } };
})();

// ---- hypothesis tests -------------------------------------------------------------------------------------------------
const nullValue = (k, label, def, extra = {}) => ({ k, type: 'num', label, def, ...extra });
const tests = {};

tests.contrasteHipotesisMedia = { fields: [numVar('x', 'Variable (pick one)', { compact: true }), knownVariance, sigma('s2', '', v => v.variance === 'known', 'Known variance value'), alternative('Population mean != mu0', 'Population mean < mu0', 'Population mean > mu0'), nullValue('mu0', 'Null hypothesis: mu =', '0.0'), confidence],
  code: (v, c) => {
    const x = `${c.ds}$${S(v.x)}`, known = v.variance === 'known', mu0 = Number(v.mu0);
    return testReport({ title: known ? `${t('Hypothesis Testing for the mean with known variance =')} ${Number(v.s2)}` : t('Hypothesis Testing for the mean with unknown variance'),
      command: () => [known ? `aux<-MKV.test(${x}, sd=${Math.sqrt(Number(v.s2))}, alternative=${altQuoted(v)}, mu=${mu0}, conf.level=${v.conf})` : `aux<-t.test(${x}, alternative=${altQuoted(v)}, mu=${mu0}, conf.level=${v.conf})`],
      variableLine: () => `${t('Variable')}: ${v.x}\\n`, distribution: distributions.zOrDf,
      hAlt: w => `${altText(w, t('Population mean is less than'), t('Population mean is greater than'), t('Population mean is not equal to'))} ${mu0}` })(v);
  } };

tests.contrasteHipotesisVarianza = { fields: [numVar('x', 'Variable (pick one)', { compact: true }), unknownKnownMean, knownValue('mu', '', v => v.mean === 'known', { def: '', prompt: 'Known mean value', pattern: undefined }), alternative('Population variance != sigma^2_0', 'Population variance < sigma^2_0', 'Population variance > sigma^2_0'), nullValue('sigma20', 'Null hypothesis: sigma^2 = ', '1', { positive: true }), confidence],
  code: (v, c) => {
    const x = `${c.ds}$${S(v.x)}`, known = v.mean === 'known', s0 = Number(v.sigma20);
    return testReport({ title: known ? `${t('Hypothesis Testing for the variance with known mean =')} ${Number(v.mu)}` : t('Hypothesis Testing for the variance with unknown mean'),
      command: () => [known ? `aux<-VKM.test(${x}, alternative=${altQuoted(v)}, sigma=${Math.sqrt(s0)}, mu=${Number(v.mu)}, conf.level=${v.conf})` : `aux<-VUM.test(${x}, alternative=${altQuoted(v)}, sigma=${Math.sqrt(s0)}, conf.level=${v.conf})`],
      variableLine: () => `${t('Variable')}: ${v.x}\\n`, distribution: distributions.df1,
      hAlt: w => `${altText(w, t('Population variance is less than'), t('Population variance is greater than'), t('Population variance is not equal to'))} ${s0}` })(v);
  } };

tests.contrastHipotesisProporcion = { fields: [...proportionSource(), alternative('Population proportion != p0', 'Population proportion < p0', 'Population proportion > p0'), nullValue('p0', 'Null hypothesis: p =', '0.5', { min: 0, max: 1 }), confidence],
  check: v => proportionCheck(v) || (Number(v.p0) <= 0 || Number(v.p0) >= 1 ? 'Value for the null hypothesis must be between 0 and 1 (and not be)' : undefined),
  code: (v, c) => {
    const p0 = Number(v.p0);
    const hAlt = w => `${altText(w, t('Population proportion is less than'), t('Population proportion is greater than'), t('Population proportion is not equal to'))} ${p0}`;
    if (v.x && !(v.succ.trim() || v.fail.trim())) {
      const x = `${c.ds}$${S(v.x)}`, level = rs(pickedLevel(v.level));
      return testReport({ title: t('Hypothesis Testing for a proportion'), estimate: 'one',
        command: () => [`exitos<-sum(${x} == ${level},na.rm = TRUE)`, `total<-length(${x})`, `aux<- Cprop.test(ex=exitos, nx=total, p.null=${p0}, alternative=${altQuoted(v)})`, ...levelsLines(x, level)],
        variableLine: () => `${t('No. successes')}: ${v.x} [${pickedLevel(v.level)} vs.", levelsaux,"] --> ${t('No. successes')} = ",exitos," -- ${t('No. attempts')} =", total,"\\n"`.replace(/"$/, ''),
        distribution: distributions.normal, hAlt })(v);
    }
    const s = Number(v.succ), n = s + Number(v.fail);
    return testReport({ title: t('Hypothesis Testing for a proportion'), command: () => [`aux<- Cprop.test(ex=${s}, nx=${n},p.null=${p0}, alternative=${altQuoted(v)})`],
      variableLine: () => `${t('Sample')}: ${t('No. successes')} = ${s} -- ${t('No. attempts')} = ${n}\\n`, distribution: distributions.normal, hAlt })(v);
  } };

tests.contrasteHipotesisMediasIndependientes = (() => { const lv = groupLevels('g'); return { fields: [numVar('x', 'Variable (pick one)', { compact: true }), factor('g', 'Groups (pick one)', { compact: true }), lv.g1, lv.g2, variancesChoice,
    sigma('s1', '   Sigma^2_1', v => v.variances === 'known'), sigma('s2', '   Sigma^2_2', v => v.variances === 'known'), alternative('Population mean difference != mu0_1-mu0_2', 'Population mean difference < mu0_1-mu0_2', 'Population mean difference > mu0_1-mu0_2'), nullValue('mu0', 'Null hypothesis: mu_1 - mu_2 = ', '0.0'), confidence],
  check: v => (pickedLevel(v.level1) === pickedLevel(v.level2) ? 'Group 1 and Group 2 must not coincide' : undefined),
  code: (v, c) => {
    const [l1, l2] = [pickedLevel(v.level1), pickedLevel(v.level2)], mu0 = Number(v.mu0);
    const calls = { known: `aux<-DMKV.test(var1, var2, sdx=${Math.sqrt(Number(v.s1))}, sdy=${Math.sqrt(Number(v.s2))}, difmu=${mu0}, alternative=${altQuoted(v)}, conf.level=${v.conf})`,
      equal: `aux<-t.test(var1, var2, var.equal = TRUE, mu=${mu0}, alternative=${altQuoted(v)}, conf.level=${v.conf})`, unequal: `aux<-t.test(var1, var2, mu=${mu0}, alternative=${altQuoted(v)}, conf.level=${v.conf})` };
    const title = v.variances === 'known' ? `${t('Hypothesis Testing for the mean difference of two independent samples with known variances')} (Sigma^2_1= ${Number(v.s1)}, Sigma^2_2= ${Number(v.s2)})`
      : v.variances === 'equal' ? t('Hypothesis Testing for the mean difference of two independent samples with unknown and equal variances')
        : t('Hypothesis Testing for the mean difference of two independent samples with unknown and unequal variances');
    return testReport({ title, estimate: 'two',
      command: () => [`var1<-subset(${c.ds}, ${S(v.g)}=="${l1}", select=${S(v.x)})`, `var2<-subset(${c.ds}, ${S(v.g)}=="${l2}", select=${S(v.x)})`, calls[v.variances]],
      variableLine: () => `${t('Variable')}: ${v.x}\\n${t('Groups')}: ${v.g} [${l1} vs. ${l2}]\\n`, distribution: distributions.zOrDfIndependent,
      hAlt: w => `${altText(w, t('Population difference is less than'), t('Population difference is greater than'), t('Population difference is not equal to'))} ${mu0}` })(v);
  } }; })();

tests.contrasteHipotesisMediasPareadas = { fields: [numVar('x', 'First variable (pick one)', { compact: true }), numVar('y', 'Second variable (pick one)', { exclude: ['x'], compact: true }), alternative('Difference between population means != mu0_1-mu0_2', 'Difference between population means < mu0_1-mu0_2', 'Difference between population means > mu0_1-mu0_2'), nullValue('mu0', 'Null hypothesis: mu_1 - mu_2 =', '0.0'), confidence],
  code: (v, c) => {
    const mu0 = Number(v.mu0);
    return testReport({ title: t('Hypothesis Testing for the mean difference of two paired samples'),
      command: () => [`aux<-t.test(${c.ds}$${S(v.x)}, ${c.ds}$${S(v.y)}, mu=${mu0}, alternative=${altQuoted(v)}, paired = TRUE, conf.level=${v.conf})`],
      variableLine: () => `Variables: ${v.x} vs. ${v.y}\\n`, distribution: distributions.df,
      hAlt: w => `${altText(w, t('Population difference is less than'), t('Population difference is greater than'), t('Population difference is not equal to'))} ${mu0}` })(v);
  } };

tests.contrasteHipotesis2Varianzas = (() => { const lv = groupLevels('g'); return { fields: [numVar('x', 'Variable (pick one)', { compact: true }), factor('g', 'Groups (pick one)', { compact: true }), lv.g1, lv.g2, alternative('Ratio of population variances != sigma^2_1/sigma^2_2', 'Ratio of population variances < sigma^2_1/sigma^2_2', 'Ratio of population variances > sigma^2_1/sigma^2_2'),
    nullValue('r0', 'Null hypothesis: sigma^2_1/sigma^2_2 = ', '1', { positive: true }), confidence],
  check: v => (pickedLevel(v.level1) === pickedLevel(v.level2) ? 'Group 1 and Group 2 must not coincide' : undefined),
  code: (v, c) => {
    const [l1, l2] = [pickedLevel(v.level1), pickedLevel(v.level2)], r0 = Number(v.r0);
    return testReport({ title: `${t('Hypothesis testing for the ratio of two variances')} `,
      command: () => [`var1<-subset(${c.ds},${S(v.g)}=="${l1}", select=${S(v.x)})`, `var2<-subset(${c.ds},${S(v.g)}=="${l2}", select=${S(v.x)})`,
        `aux<-var.test(var1[,1], var2[,1], ratio=${r0}, alternative=${altQuoted(v)}, conf.level=${v.conf})`],
      variableLine: () => `${t('Variable')}: ${v.x}\\n${t('Groups')}: ${v.g} [${l1} vs. ${l2}]\\n`, distribution: distributions.df2,
      hAlt: w => `${altText(w, t('Ratio of population variances is less than '), t('Ratio of population variances is greater than '), t('Ratio of population variances is not equal to '))}${r0}` })(v);
  } }; })();

tests.contrasteHipotesisDiferenciaProporciones = (() => { const lv = groupLevels('g'); return { fields: [factor('g', 'Groups (pick one)', { compact: true }), lv.g1, lv.g2, { k: 'x', type: 'var', kind: 'factor', optional: true, exclude: ['g'], label: 'Variable' },
    { k: 'success', type: 'rlist', of: 'x', single: true, selectFirst: true, label: 'Success', exprFor: (x, c) => `levels(as.factor(${c.ds}$${S(x)}))` },
    countField('s1', 'No. successes'), countField('f1', 'No. failures'), countField('s2', 'No. successes'), countField('f2', 'No. failures'), alternative('Population proportion difference != p0_1 - p0_2', 'Population proportion difference < p0_1 - p0_2', 'Population proportion difference > p0_1 - p0_2'),
    nullValue('d0', 'Null hypothesis: p_1 - p_2 = ', '0', { min: -1, max: 1 }), confidence],
  check: v => {
    const typed = [v.s1, v.f1, v.s2, v.f2].some(x => x.trim() !== '');
    if (!typed) return v.g && v.x && pickedLevel(v.level1) !== pickedLevel(v.level2) ? undefined : 'Group 1, Group 2 and Success must be selected';
    return [v.s1, v.f1, v.s2, v.f2].some(x => x.trim() === '') ? 'Successes number and failures number must be provided' : undefined;
  },
  code: (v, c) => {
    const d0 = Number(v.d0);
    const hAlt = w => `${altText(w, t('Population difference is less than'), t('Population difference is greater than'), t('Population difference is not equal to'))} ${d0}`;
    if (v.g && v.x && ![v.s1, v.f1, v.s2, v.f2].some(x => x.trim())) {
      const g = `${c.ds}$${S(v.g)}`, x = `${c.ds}$${S(v.x)}`, [l1, l2] = [rs(pickedLevel(v.level1)), rs(pickedLevel(v.level2))], ok = rs(pickedLevel(v.success));
      return testReport({ title: t('Hypothesis testing for difference of proportions'), estimate: 'two',
        command: () => [`exitos<-sum(${g} == ${l1} & ${x}==${ok},na.rm = TRUE)`, `total<-sum(${g} == ${l1},na.rm = TRUE)`, `exitos2<-sum(${g} == ${l2} & ${x}==${ok},na.rm = TRUE)`, `total2<-sum(${g} == ${l2},na.rm = TRUE)`,
          `aux<- Cprop.test(ex=exitos, nx=total,ey=exitos2,ny=total2, p.null=${d0}, alternative=${altQuoted(v)})`],
        variableLine: () => `${t('Variable')}: ${v.x}[ ${pickedLevel(v.success)} vs. ${t('Other levels')} ]\\n${t('Group 1')}: ${v.g} [ ${pickedLevel(v.level1)} ] --> ${t('No. successes')} = ",exitos," -- ${t('No. attempts')} =", total,"\\n${t('Group 2')}: ","${v.g} [ ${pickedLevel(v.level2)} ]--> ${t('No. successes')} = ",exitos2," -- ${t('No. attempts')} =", total2,"\\n`,
        distribution: distributions.normal, hAlt })(v);
    }
    const [s1, s2] = [Number(v.s1), Number(v.s2)], [n1, n2] = [s1 + Number(v.f1), s2 + Number(v.f2)];
    return testReport({ title: t('Hypothesis testing for difference of proportions'), estimate: 'two',
      command: () => [`aux<- Cprop.test(ex=${s1}, nx=${n1}, ey=${s2}, ny=${n2}, p.null=${d0}, alternative=${altQuoted(v)})`],
      variableLine: () => `${t('Sample 1')}: ${t('No. successes')} = ${s1} -- ${t('No. attempts')} = ${n1}\\n${t('Sample 2')}: ${t('No. successes')} = ${s2} -- ${t('No. attempts')} = ${n2}\\n`,
      distribution: distributions.normal, hAlt })(v);
  } }; })();

module.exports = { ...ci, ...tests };

  };
  __modules["vendor/rcmdr/catalog/teachstat.js"] = function(require, module, exports, __filename, __dirname) {
// Commands of the "Basic Statistics" menu that the RcmdrPlugin.TeachStat plug-in adds to R Commander.
// Labels reuse the plug-in's own English strings, so they pick up its Spanish translation, and the code is
// the one its dialogs generate (the functions come from the plug-in, loaded by attach_rcmdr()).
const { rs, rc, rbool, S, splitList } = require('../lib/rhelpers');
const { numVar, numVars, factor, groups } = require('./common');

const flagsOf = (label, items, extra = {}) => ({ k: 'stats', type: 'flags', label, items, ...extra });
const lines = (...parts) => parts.flat().filter(Boolean).join('\n');

const STATS = [['mean', 'Mean', true], ['sd', 'Standard Deviation', true], ['se(mean)', 'Standard Error of Mean', false], ['IQR', 'Interquartile Range', true],
  ['quantiles', 'Quantiles:', true], ['cv', 'Coefficient of Variation', false], ['skewness', 'Skewness', false], ['kurtosis', 'Kurtosis', false]];
const statsField = (extra = []) => flagsOf('', [...STATS.slice(0, 4), ...extra, ...STATS.slice(4)], { prompt: 'Statistics' });
const quantilesField = { k: 'q', type: 'numlist', label: '', prompt: 'Quantiles:', def: '0,0.25,0.5,0.75,1', when: v => v.stats.quantiles };
const typeField = { k: 'type', type: 'choice', label: '', prompt: 'Type of skewness and kurtosis', choices: [['1', 'Type 1'], ['2', 'Type 2'], ['3', 'Type 3']], def: '2',
  when: v => v.stats.skewness || v.stats.kurtosis };
const chosen = v => STATS.map(s => s[0]).concat('mode').filter(k => v.stats[k]);
const statistics = v => `c(${chosen(v).map(rs).join(', ')})`;
const quantiles = v => (v.stats.quantiles ? (v.q.length === 1 ? v.q[0] : `c(${v.q.join(',')})`) : 'NULL');
const dsCols = (c, vars) => (vars.length === 1 ? `${c.ds}[${rs(vars[0])}]` : `${c.ds}[${rc(vars)}]`);
const groupArg = (c, g) => (g ? `${c.ds}$${S(g)}` : 'NULL');

// Class intervals for the frequency table: a number of breaks, the breaks themselves, an algorithm or a sequence.
const breaksFields = (extraWhen = () => true) => [
  { k: 'how', type: 'choice', label: 'Breaks', choices: [['ncortes', 'Breaks number:'], ['vcortes', 'Breaks vector:'], ['alcortes', 'Breaks algorithm:'], ['seqcortes', 'From:']],
    when: v => v.flags.table && extraWhen(v) },
  { k: 'nbreaks', type: 'num', int: true, min: 2, def: '10', label: 'Breaks number:', when: v => v.flags.table && extraWhen(v) && v.how === 'ncortes' },
  { k: 'vbreaks', type: 'numlist', def: '0,10,20,30', label: 'Breaks vector:', when: v => v.flags.table && extraWhen(v) && v.how === 'vcortes' },
  { k: 'albreaks', type: 'choice', label: 'Breaks algorithm:', choices: [['Sturges', 'Sturges'], ['Scott', 'Scott'], ['FD', 'FD']], when: v => v.flags.table && extraWhen(v) && v.how === 'alcortes' },
  { k: 'from', type: 'num', def: '0', label: 'From:', when: v => v.flags.table && extraWhen(v) && v.how === 'seqcortes' },
  { k: 'to', type: 'num', def: '10', label: 'to:', when: v => v.flags.table && extraWhen(v) && v.how === 'seqcortes' },
  { k: 'by', type: 'num', def: '1', label: 'by:', when: v => v.flags.table && extraWhen(v) && v.how === 'seqcortes' }
];
const breaks = v => {
  if (!v.flags.table) return 'NULL';
  switch (v.how) {
    case 'ncortes': return v.nbreaks;
    case 'vcortes': return `c(${v.vbreaks.join(',')})`;
    case 'alcortes': return rs(v.albreaks);
    default: return `seq(from = ${v.from}, to = ${v.to}, by = ${v.by})`;
  }
};
const tableFlag = [['table', 'Frequency table', false]];

// ---- Random variables: the distribution families of the plug-in (built with the distr package) ----------------
const FAMILIES = [
  { id: 'normal', title: 'Normal', ctor: 'Norm', params: [['mean', 'Mean', '0'], ['sd', 'Standard deviation', '1', { positive: true }]] },
  { id: 't', title: 't', ctor: 'Td', params: [['df', 'Degrees of freedom', '1', { positive: true }]] },
  { id: 'chisq', title: 'ChiSquared', ctor: 'Chisq', params: [['df', 'Degrees of freedom', '1', { positive: true }]] },
  { id: 'F', title: 'F', ctor: 'Fd', params: [['df1', 'Numerator degrees of freedom', '1', { positive: true }], ['df2', 'Denominator degrees of freedom', '1', { positive: true }]] },
  { id: 'exponential', title: 'Exponential', ctor: 'Exp', params: [['rate', 'Rate', '1', { positive: true }]] },
  { id: 'uniform', title: 'Uniform', ctor: 'Unif', params: [['Min', 'Minimum', '0'], ['Max', 'Maximum', '1']],
    check: v => (Number(v.p_Min) >= Number(v.p_Max) ? 'Lower limit must be less than upper limit.' : undefined) },
  { id: 'binomial', title: 'Binomial', ctor: 'Binom', discrete: true, xlab: 'Number of Successes',
    params: [['size', 'Binomial trials', '1', { positive: true, round: true }], ['prob', 'Probability of success', '0.5', { min: 0, max: 1 }]] },
  { id: 'Poisson', title: 'Poisson', ctor: 'Pois', discrete: true, xlab: 'x', params: [['lambda', 'Mean', '1', { min: 0 }]] },
  { id: 'geom', title: 'Geometric', ctor: 'Geom', discrete: true, xlab: 'Number of Failures until Success', params: [['prob', 'Probability of success', '0.5', { min: 0, max: 1 }]] },
  { id: 'generic', title: 'Generic', generic: 'AbscontDistribution', params: [['dist', 'Distribution (pick one)']] },
  { id: 'Dgeneric', title: 'Generic', sampleName: 'DGenericSamples', generic: 'DiscreteDistribution', discrete: true, xlab: 'x', params: [['dist', 'Distribution (pick one)']] },
  { id: 'negbinomial', title: 'NegativeBinomial', ctor: 'Nbinom', discrete: true, xlab: 'Number of Failures Until Target Successes',
    params: [['size', 'Target number of successes', '0', { min: 0, round: true }], ['prob', 'Probability of success', '0.5', { min: 0, max: 1 }]] }
];
const objectsOfClass = cls => `local({ n <- ls(globalenv()); n[vapply(n, function(x) methods::is(get(x, globalenv()), "${cls}"), logical(1))] })`;
const paramFields = fam => fam.generic ? [{ k: 'p_dist', type: 'rlist', single: true, selectFirst: true, label: 'Distribution (pick one)', expr: () => objectsOfClass(fam.generic) }] : fam.params.map(([k, label, def, o = {}]) => ({ k: `p_${k}`, type: 'num', label, def, ...(o.positive && { positive: true }), ...(o.min !== undefined && { min: o.min }), ...(o.max !== undefined && { max: o.max }) }));
const paramValue = (fam, v, k) => {
  const o = fam.params.find(p => p[0] === k)[3] || {};
  const n = Number(v[`p_${k}`]);
  return String(o.round ? Math.round(n) : n);
};
// The distribution as the plug-in writes it, e.g. Norm(mean=0, sd=1), qualified so distr need not be attached.
const distribution = (fam, v) => fam.generic ? [].concat(v.p_dist)[0] : `distr::${fam.ctor}(${fam.params.map(([k]) => `${k}=${paramValue(fam, v, k)}`).join(', ')})`;
const mainTitle = (fam, v) => {
  if (fam.generic) return `${fam.title} Distribution: Distribution=${[].concat(v.p_dist)[0]}`;
  const text = fam.id === 'negbinomial' ? `Trials=${paramValue(fam, v, 'size')}, Prob=${paramValue(fam, v, 'prob')}`
    : fam.id === 'F' ? `Numerator df = ${paramValue(fam, v, 'df1')}, Denominator df = ${paramValue(fam, v, 'df2')}`
      : fam.params.map(([k, label]) => `${label}=${paramValue(fam, v, k)}`).join(', ');
  return `${fam.title} Distribution: ${text}`;
};
const colorField = (k, label, def) => ({ k, type: 'text', def, label, compact: true, pattern: /^\S+$/, error: 'Enter a color name or a hex code.' });
const LEGEND_POSITIONS = ['topright', 'topleft', 'bottomright', 'bottomleft', 'top', 'bottom', 'left', 'right', 'center'].map(p => [p, p]);
const numberList = text => String(text || '').trim().split(/[\s,]+/).filter(Boolean);
const validNumbers = list => list.every(x => /^[-+]?(Inf|\d*\.?\d+([eE][-+]?\d+)?)$/.test(x));
// The shade the plug-in uses for the regions: from the chosen colour towards white.
const shades = (color, n) => `(grDevices::colorRampPalette(c(${rs(color)}, rgb((grDevices::colorRamp(c(${rs(color)}, "white")))(0.8), maxColorValue = 255))))(${n})`;

function distributionCommands(fam) {
  const prefix = fam.id;
  const params = paramFields(fam);
  const famCheck = fam.check;
  const out = {};

  out[`${prefix}DistrQuantiles`] = { ds: false,
    fields: [{ k: 'probs', type: 'numlist', label: 'Probabilities', def: '' }, ...params,
      { k: 'tail', type: 'choice', label: '', prompt: 'Tail', choices: [['lower', 'Lower tail'], ['upper', 'Upper tail']] }],
    check: famCheck,
    code: v => `distr::q(${distribution(fam, v)})(c(${v.probs.join(',')}), lower.tail=${rbool(v.tail === 'lower')})` };

  out[`${prefix}ProbabilitiesInter`] = { ds: false,
    fields: [...params,
      { k: 'hp', type: 'note', heading: true, label: 'Probabilities:' },
      { k: 'from', type: 'text', optional: true, def: '', label: 'From (>)', pattern: /^[\s,\-+.\dEeInf]*$/, error: 'Enter numbers separated by commas.', sample: '-1' },
      { k: 'to', type: 'text', optional: true, def: '', label: 'To (<=)', pattern: /^[\s,\-+.\dEeInf]*$/, error: 'Enter numbers separated by commas.', sample: '1' },
      { k: 'flags', type: 'flags', label: '', items: [['plot', 'Plot region', false]] },
      colorField('color', ' color: ', 'gray'),
      { k: 'legend', type: 'choice', label: 'Position of Legend', choices: [['topright', 'Top right'], ['topleft', 'Top left'], ['top', 'Top center']] }],
    check(v) {
      const from = numberList(v.from), to = numberList(v.to);
      if (!from.length && !to.length) return 'No values specified.';
      if (!validNumbers(from) || !validNumbers(to)) return 'The values must be a list of numbers.';
      const lo = from.length ? from.map(Number) : [-Infinity], hi = to.length ? to.map(Number) : [Infinity];
      const n = Math.max(lo.length, hi.length);
      for (let i = 0; i < n; i++) if (!(hi[i % hi.length] > lo[i % lo.length])) return "'to' must be greater than 'from'.";
      return famCheck?.(v);
    },
    code(v) {
      const from = numberList(v.from).join(',') || '-Inf', to = numberList(v.to).join(',') || 'Inf';
      const n = Math.max(numberList(v.from).length, numberList(v.to).length, 1);
      const regions = Array.from({ length: n }, (_, i) => `c(${(numberList(v.from).length ? numberList(v.from) : ['-Inf'])[i % Math.max(numberList(v.from).length, 1)]}, ${(numberList(v.to).length ? numberList(v.to) : ['Inf'])[i % Math.max(numberList(v.to).length, 1)]})`);
      const ylab = fam.discrete ? 'Probability Mass' : 'Density';
      return lines('local({', `  .D <- ${distribution(fam, v)}`, `  .fr <- c(${from})`, `  .to <- c(${to})`, '  .p <- distr::p(.D)(.to) - distr::p(.D)(.fr)',
        '  cat(paste("P(",.fr," < X <= ",.to,") = ",.p,sep="",collapse="\\n"),"\\n")',
        v.flags.plot && `  .col <- ${shades(v.color, n)}`,
        v.flags.plot && `  plotRegions(.D, regions=list(${regions.join(', ')}), col=.col, legend=FALSE, to.draw.arg=1, mfColRow=FALSE, xlab=${rs(fam.discrete ? fam.xlab : 'x')}, ylab=${rs(ylab)}, main=paste(${rs(mainTitle(fam, v))}))`,
        v.flags.plot && `  legend(${rs(v.legend)},legend=c(paste("P(",.fr," < X <= ",.to,")=",round(.p,4),sep="")), col=.col,pch = 15, pt.cex = 2.5,inset=0.02)`, '})');
    } };

  if (fam.discrete) {
    out[`${prefix}DistrMass`] = { ds: false,
      fields: [...params, { k: 'flags', type: 'flags', label: '', items: [['cum', 'Show cumulative probabilities', false]] }],
      check: famCheck,
      code: v => lines('local({', `  .D <- ${distribution(fam, v)}`, '  .p <- distr::d(.D)(distr::support(.D))',
        `  .Table <- data.frame(Probability=.p${v.flags.cum ? ', Cumulative=cumsum(.p)' : ''})`, '  rownames(.Table) <- distr::support(.D)', '  print(.Table)', '})') };
  }

  out[`${prefix}DistrPlot`] = { ds: false,
    fields: [...params,
      { k: 'flags', type: 'flags', label: 'Select function to plot:', items: [['cum', 'Plot distribution function', false], ['dens', fam.discrete ? 'Plot probability mass function' : 'Plot density function', true]] },
      { k: 'by', type: 'choice', label: 'Optionally specify regions under the density function by', choices: [['values', 'x-values'], ['quantiles', 'quantiles']] },
      { k: 'hr', type: 'note', heading: true, label: 'Regions to Fill (specify one or two, or leave blank)' },
      { k: 'from1', type: 'text', optional: true, def: '', compact: true, label: 'Region 1: from ', pattern: /^\s*(-?Inf|[-+]?\d*\.?\d+([eE][-+]?\d+)?)?\s*$/, error: 'Enter a number.', sample: '-1' },
      { k: 'to1', type: 'text', optional: true, def: '', compact: true, label: ' to ', pattern: /^\s*(-?Inf|[-+]?\d*\.?\d+([eE][-+]?\d+)?)?\s*$/, error: 'Enter a number.', sample: '1' },
      colorField('color1', ' color ', 'gray'),
      { k: 'from2', type: 'text', optional: true, def: '', compact: true, label: 'Region 2: from ', pattern: /^\s*(-?Inf|[-+]?\d*\.?\d+([eE][-+]?\d+)?)?\s*$/, error: 'Enter a number.', sample: '0.2' },
      { k: 'to2', type: 'text', optional: true, def: '', compact: true, label: ' to ', pattern: /^\s*(-?Inf|[-+]?\d*\.?\d+([eE][-+]?\d+)?)?\s*$/, error: 'Enter a number.', sample: '0.4' },
      colorField('color2', ' color ', 'gray'),
      { k: 'legend', type: 'choice', label: 'Position of Legend', choices: [['topright', 'Top right'], ['topleft', 'Top left'], ['top', 'Top center']] }],
    check: v => (!v.flags.cum && !v.flags.dens ? 'No plot selected.' : v.from1.trim() && !v.to1.trim() ? "You must specify 'from' and 'to' for at least one range." : famCheck?.(v)),
    code(v) {
      const main = `main=paste(${rs(mainTitle(fam, v))})`;
      const ylab = fam.discrete ? 'Probability Mass' : 'Density';
      const xlab = fam.discrete ? fam.xlab : 'x';
      const both = v.flags.cum && v.flags.dens;
      const regions = v.flags.dens && v.from1.trim() && v.to1.trim();
      const edge = value => (v.by === 'quantiles' ? `distr::q(.D)(${value.trim() || '0'})` : value.trim() || '-Inf');
      const region = (a, b) => `c(${edge(a)}, ${v.by === 'quantiles' && !b.trim() ? '1' : b.trim() ? edge(b) : 'Inf'})`;
      const cum = v.flags.cum && `\n  plotRegions(.D, to.draw.arg=2, pch.u="", cex.points=par("cex"), verticals=FALSE, mfColRow=FALSE, xlab=${rs(xlab)}, ylab="Cumulative Probability", ${main})`;
      let dens = '';
      if (v.flags.dens && !regions) dens = `\n  plotRegions(.D, to.draw.arg=1, mfColRow=FALSE, xlab=${rs(xlab)}, ylab=${rs(ylab)}, ${main})`;
      if (regions) {
        const second = v.from2.trim() && v.to2.trim();
        dens = `\n  plotRegions(.D, regions=list(${region(v.from1, v.to1)}${second ? `, ${region(v.from2, v.to2)}` : ''}), col=c(${rs(v.color1)}${second ? `, ${rs(v.color2)}` : ''}), ` +
          `legend.pos=${rs(v.legend)}, to.draw.arg=1, mfColRow=FALSE, xlab=${rs(xlab)}, ylab=${rs(ylab)}, ${main})`;
      }
      return ['local({', `  .D <- ${distribution(fam, v)}`, both && '  opar <- par(mfrow=c(1,2))', cum && cum.replace(/^\n/, ''), dens && dens.replace(/^\n/, ''), both && '  par(opar)', '})'].filter(Boolean).join('\n');
    } };

  out[`${prefix}DistrCharac`] = { ds: false,
    fields: [...params,
      { k: 'flags', type: 'flags', label: 'Characteristics', items: [['expectation', 'Expectation', true], ['median', 'Median', false], ['sd', 'Standard Deviation', true], ['IQR', 'Interquartile Range', false], ['skewness', 'Skewness', false], ['kurtosis', 'Kurtosis', false], ['moment', 'Moment of order:', false], ['cmoment', 'Central moment of order:', false]] },
      { k: 'k', type: 'num', int: true, min: 1, def: '2', label: 'Moment of order:', when: v => v.flags.moment },
      { k: 'ck', type: 'num', int: true, min: 1, def: '2', label: 'Central moment of order:', when: v => v.flags.cmoment }],
    check: v => (!Object.values(v.flags).some(Boolean) ? 'No characteristics selected.' : famCheck?.(v)),
    code(v) {
      const chosen = Object.keys(v.flags).filter(k => v.flags[k]);
      return `characRV(${distribution(fam, v)}, charact=c(${chosen.map(rs).join(', ')})${v.flags.moment ? `, moment=${v.k}` : ''}${v.flags.cmoment ? `, cmoment=${v.ck}` : ''})`;
    } };

  const name = fam.sampleName || `${fam.title}Samples`;
  out[`${prefix}DistrSamples`] = { ds: false, activeDataset: v => v.name,
    fields: [{ k: 'name', type: 'name', label: 'Enter name for data set:', def: name }, ...params,
      { k: 'nsamples', type: 'num', int: true, positive: true, def: '100', label: 'Number of samples (rows) ' },
      { k: 'nobs', type: 'num', int: true, positive: true, def: '1', label: 'Number of observations (columns) ' },
      { k: 'flags', type: 'flags', label: 'Add to Data Set:', items: [['mean', 'Sample means', false], ['sum', 'Sample sums', false], ['sd', 'Sample standard deviations', false]] }],
    check: famCheck,
    code(v) {
      const n = v.name, obs = Number(v.nobs), samples = Number(v.nsamples);
      const summaries = [v.flags.mean && `  mean <- rowMeans(${n}[,1:${obs}])`, v.flags.sum && `  sum <- rowSums(${n}[,1:${obs}])`, v.flags.sd && `  sd <- apply(${n}[,1:${obs}], 1, sd)`].filter(Boolean);
      return lines(`${n} <- as.data.frame(matrix(distr::r(${distribution(fam, v)})(${samples}*${obs}), ncol=${obs}))`,
        samples === 1 ? `rownames(${n}) <- "sample"` : `rownames(${n}) <- paste("sample", 1:${samples}, sep="")`,
        obs === 1 ? `colnames(${n}) <- "obs"` : `colnames(${n}) <- paste("obs", 1:${obs}, sep="")`,
        summaries.length && `${n} <- within(${n}, {\n${summaries.join('\n')}\n})`);
    } };
  // The plug-in attaches distr before generating any of this (its plotting and characteristics functions
  // rely on distr being on the search path), and so does the code here.
  for (const spec of Object.values(out)) { const code = spec.code; spec.code = (v, c) => `library(distr)\n${code(v, c)}`; }
  return out;
}

const distributions = Object.assign({}, ...FAMILIES.map(distributionCommands));

// ---- Defining a generic distribution ------------------------------------------------------------------------------------
const PIECES = [1, 2, 3, 4];
const numberOrBlank = /^\s*(-?Inf|[-+]?\d*\.?\d+([eE][-+]?\d+)?)?\s*$/;
const piece = k => PIECES.flatMap(i => (i < k ? [] : [
  { k: `def${i}`, type: 'text', label: 'Definition', prompt: `Definition ${i}`, def: i === 1 ? '2*x' : '', optional: i > 1, sample: 'x',
    when: v => i === 1 || (v[`def${i - 1}`] || '').trim() !== '' },
  { k: `from${i}`, type: 'text', optional: true, def: i === 1 ? '0' : '', label: 'From', compact: true, pattern: numberOrBlank, error: 'Enter a number.', sample: String(i - 1), when: v => i === 1 || (v[`def${i - 1}`] || '').trim() !== '' },
  { k: `to${i}`, type: 'text', optional: true, def: i === 1 ? '1' : '', label: 'To', compact: true, pattern: numberOrBlank, error: 'Enter a number.', sample: String(i), when: v => i === 1 || (v[`def${i - 1}`] || '').trim() !== '' }]));
const definedPieces = v => PIECES.filter(i => (v[`def${i}`] || '').trim() !== '').map(i => ({ def: v[`def${i}`].trim(), from: (v[`from${i}`] || '').trim(), to: (v[`to${i}`] || '').trim() }));

const defineContinuous = {
  fields: [{ k: 'name', type: 'name', label: 'Enter name for the distribution', def: 'MyDistribution' },
    { k: 'densorcum', type: 'choice', label: 'Select function to provide:', choices: [['dens', 'Density function'], ['cum', 'Distribution function']] }, ...piece(1)],
  check(v) {
    const pieces = definedPieces(v);
    const from = pieces.map((p, i) => (p.from === '' ? (i === 0 ? -Infinity : NaN) : Number(p.from)));
    const to = pieces.map((p, i) => (p.to === '' ? (i === pieces.length - 1 ? Infinity : NaN) : Number(p.to)));
    if (from.some(Number.isNaN)) return "Some 'from' not specified.";
    if (to.some(Number.isNaN)) return "Some 'to' not specified.";
    if (!from.every((f, i) => f < to[i])) return "'to' must be greater than 'from'.";
    if (!to.slice(0, -1).every((t0, i) => t0 <= from[i + 1])) return 'Overlapping definitions.';
    if (!to.slice(0, -1).every((t0, i) => t0 === from[i + 1])) return 'Definition intervals must be consecutive.';
    return undefined;
  },
  code(v) {
    const pieces = definedPieces(v);
    const from1 = pieces[0].from === '' ? '-Inf' : pieces[0].from;
    const toLast = pieces[pieces.length - 1].to === '' ? 'Inf' : pieces[pieces.length - 1].to;
    const ineq = pieces.length === 1 ? ' <= ' : ' < ';
    const low = from1 !== '-Inf' ? `, low1=${from1}` : '';
    const up = toLast !== 'Inf' ? `, up1=${toLast}` : '';
    const dens = v.densorcum === 'dens';
    let func = dens ? `function(y) sapply(y, function(x) {\n\t\t\t d <- if(x < ${from1}){\n\t\t\t\t\t 0` : `function(y) sapply(y, function(x, ...) {\n\t\t\t p <- if(x < ${from1}){\n\t\t\t\t\t 0`;
    pieces.forEach((p, i) => { func += `\n\t\t\t\t } else if(x${ineq}${p.to === '' ? 'Inf' : p.to}){\n\t\t\t\t\t ${dens ? p.def : `eval(D(expression(${p.def}),"x"))`}`; });
    func += `\n\t\t\t\t } else{\n\t\t\t\t\t 0 \n\t\t\t\t }\n\t\t\t return(${dens ? 'd' : 'p'})\n\t\t})${low}${up}, withStand=TRUE`;
    return `library(distr)\n${v.name} <- AbscontDistribution(d = ${func})`;
  }
};
const defineDiscrete = {
  fields: [{ k: 'name', type: 'name', label: 'Enter name for the distribution', def: 'MyDiscreteDistribution' },
    { k: 'massorcum', type: 'choice', label: 'Select function to provide:', choices: [['mass', 'Probability mass function'], ['cum', 'Distribution function']] },
    { k: 'supp', type: 'numlist', label: 'Support', def: '0,1,2' }, { k: 'proba', type: 'text', optional: true, def: '', label: 'Probabilities', pattern: /^[\s,\d.eE+-]*$/, error: 'Enter numbers separated by commas.', sample: '0,0,1' }],
  check(v) {
    const supp = v.supp.map(Number);
    if (supp.some((x, i) => i && x <= supp[i - 1])) return 'Support is not ordered.';
    const proba = numberList(v.proba).map(Number);
    if (proba.length && proba.length !== supp.length) return 'The support and the probabilities must have the same number of values.';
    if (v.massorcum === 'cum' && proba.length) {
      if (proba.some((x, i) => i && x < proba[i - 1])) return 'Probabilities are not ordered.';
      if (Math.abs(proba[proba.length - 1] - 1) > 1e-9) return 'Last probability must be 1.';
    }
    return undefined;
  },
  code(v) {
    const proba = numberList(v.proba).map(Number);
    const masses = v.massorcum === 'cum' && proba.length ? proba.map((x, i) => (i ? x - proba[i - 1] : x)) : proba;
    const clean = x => String(Math.round(x * 1e12) / 1e12);
    return `library(distr)\n${v.name} <- DiscreteDistribution(c(${v.supp.join(',')})${masses.length ? `, c(${masses.map(clean).join(',')})` : ''})`;
  }
};

// Commands the plug-in adds to R Commander's Statistics menus (means, nonparametric tests).
const extras = {
  oneWayAnovaRE: { activeModel: v => (v.method === 'mm' ? v.name : undefined),
    fields: [{ k: 'name', type: 'name', label: 'Enter name for model: ', def: c => c.fresh('AoVREModel') }, factor('g', 'Groups (pick one)'), numVar('y', 'Response Variable (pick one)'),
      { k: 'method', type: 'choice', label: 'Variance estimations:', choices: [['mm', 'Moments'], ['ml', 'Maximum likelihood'], ['reml', 'Restricted maximum likelihood (REML)']] }],
    code: (v, c) => lines(`with(${c.ds}, numSummary(${S(v.y)}, groups=${S(v.g)}, statistics=c("mean", "sd")))`,
      v.method === 'mm' ? `${v.name} <- aovremm(${S(v.y)} ~ ${S(v.g)}, data=${c.ds})$model`
        : `${v.name} <- aovreml(${S(v.y)} ~ ( 1 | ${S(v.g)} ), data=${c.ds}, REML=${rbool(v.method === 'reml')}, Lconfint=TRUE)$model`) },
  randomnessFTest: { fields: [{ k: 'x', type: 'var', kind: 'twolevel', label: 'Variable (pick one)' }],
    code: (v, c) => `with(${c.ds}, twolevelfactor.runs.test(${S(v.x)}))` },
  randomnessNTest: { fields: [numVar('x', 'Variable (pick one)'), { k: 'flags', type: 'flags', label: '', items: [['plot', 'Show graphically', false]] },
      { k: 'threshold', type: 'text', optional: true, def: '', label: 'Cut-point (median by default):', pattern: /^\s*[-+]?\d*\.?\d+([eE][-+]?\d+)?\s*$/, error: 'Cut-point must be numeric or NULL', sample: '1' }],
    code: (v, c) => `with(${c.ds}, numeric.runs.test(${S(v.x)}, threshold=${v.threshold.trim() ? Number(v.threshold) : `median(${S(v.x)},na.rm=TRUE)`}, plot=${rbool(v.flags.plot)}))` }
};

module.exports = {
  ...distributions,
  ...extras,
  genericDistrDefine: { ds: false, ...defineContinuous },
  DgenericDistrDefine: { ds: false, ...defineDiscrete },
  resumenVariablesCualitativas: {
    fields: [
      { k: 'nominal', type: 'var', kind: 'nominal', multi: true, min: 0, label: 'Nominal variables' },
      { k: 'ordinal', type: 'var', kind: 'ordinal', multi: true, min: 0, label: 'Ordinal variables' },
      { k: 'flags', type: 'flags', label: '', items: [['sort', 'Sort by frequency', false]] },
      { k: 'p', type: 'num', min: 0, max: 1, def: '0.5', label: 'Quantile:' }],
    check: v => (v.nominal.length || v.ordinal.length ? undefined : 'At least one variable must be selected'),
    code(v, c) {
      const frame = vars => (!vars.length ? 'NULL' : vars.length === 1 ? `${c.ds}[${rs(vars[0])}]` : `${c.ds}[,${rc(vars)}]`);
      return `calcular_frecuencia(df.nominal=${frame(v.nominal)}, ordenado.frec=${rbool(v.flags.sort)}, df.ordinal=${frame(v.ordinal)}, cuantil.p=${v.p}, iprint = TRUE)`;
    } },

  resumenNumericoVContinua: {
    fields: [numVars('xs', 'Variables (pick one or more)'), { ...groups('g', 'Group (pick one)'), compact: true }, statsField(), quantilesField, typeField,
      { k: 'flags', type: 'flags', label: '', items: tableFlag }, ...breaksFields()],
    code: (v, c) => `calcularResumenVariablesContinuas(data=${dsCols(c, v.xs)}${v.g ? `, groups=${groupArg(c, v.g)}` : ''}, statistics=${statistics(v)}, ` +
      `quantiles=${quantiles(v)}${v.type && (v.stats.skewness || v.stats.kurtosis) ? `, type=${rs(v.type)}` : ''}, tablaFrecuencia=${rbool(v.flags.table)}, cortes=${breaks(v)})` },

  resumenNumericoVDiscreta: {
    fields: [numVars('xs', 'Variables (pick one or more)'), { ...groups('g', 'Group (pick one)'), compact: true }, statsField(), quantilesField,
      { k: 'flags', type: 'flags', label: '', items: tableFlag }, ...breaksFields()],
    code: (v, c) => `calcularResumenVariablesDiscretas(data=${dsCols(c, v.xs)}, statistics =${statistics(v)}, quantiles = ${quantiles(v)}, ` +
      `groups=${groupArg(c, v.g)}, tablaFrecuencia=${rbool(v.flags.table)}, cortes=${breaks(v)})` },

  resumenNumericoPonderada: {
    fields: [numVars('xs', 'Variables (pick one or more)'), numVar('w', 'Weight variable', { exclude: ['xs'], compact: true }), { ...groups('g', 'Group (pick one)'), compact: true }, statsField(), quantilesField, typeField],
    code: (v, c) => `W.numSummary(data=${dsCols(c, v.xs)}, statistics =${statistics(v)}, quantiles = ${quantiles(v)}, weights=${c.ds}$${S(v.w)}, groups=${groupArg(c, v.g)})` },

  resumenDatosTabulados: {
    fields: [numVar('lo', 'Lower bound', { compact: true }), numVar('up', 'Upper bound', { exclude: ['lo'], compact: true }), numVar('ni', 'Frequency', { exclude: ['lo', 'up'], compact: true }),
      flagsOf('', [...STATS.slice(0, 4), ['mode', 'Mode', false], ...STATS.slice(4)]), quantilesField,
      { k: 'flags', type: 'flags', label: '', items: tableFlag }],
    code: (v, c) => `calcularResumenDatosTabulados(l_inf=${c.ds}$${S(v.lo)}, l_sup=${c.ds}$${S(v.up)}, ni=${c.ds}$${S(v.ni)}, statistics =${statistics(v)}, ` +
      `quantiles = ${quantiles(v)}, tablaFrecuencia=${rbool(v.flags.table)})` }
};

  };
  __modules["vendor/rcmdr/lib/dialog.js"] = function(require, module, exports, __filename, __dirname) {
const { isNumber, isNumericExpression, splitList, isSyntactic } = require('./rhelpers');

const FACTORLIKE = ['factor', 'ordered', 'character', 'logical'];
const KINDS = {
  numeric: v => v.kind === 'numeric',
  factor: v => FACTORLIKE.includes(v.kind),
  twolevel: v => FACTORLIKE.includes(v.kind) && v.levels === 2,
  discrete: v => v.kind === 'numeric' && v.discrete,
  character: v => v.kind === 'character',
  realfactor: v => v.kind === 'factor' || v.kind === 'ordered',
  // TeachStat's "Change variables type": nominal and ordinal factors, and what is neither factor nor number.
  nominal: v => v.kind === 'factor',
  ordinal: v => v.kind === 'ordered',
  other: v => !['factor', 'ordered', 'numeric'].includes(v.kind),
  any: () => true
};
const NONE = Symbol('none');

// Asks the fields of a command one by one with quick picks and input boxes.
// Returns the collected values, or undefined when the user cancels.
class Dialog {
  // env: { vscode, t, state, dataset, activeModel, ctx, session }
  constructor(env) { Object.assign(this, env); }

  get vars() { return this.state?.datasets[this.dataset]?.vars; }

  async run(command, title) {
    this.title = title;
    const values = {};
    const fields = command.fields || [];
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      if (field.type === 'note' || (field.when && !field.when(values))) continue;
      this.step = `${i + 1}/${fields.length}`;
      const answer = await this.field(field, values);
      if (answer === undefined) return undefined;
      values[field.k] = answer === NONE ? undefined : answer;
    }
    if (command.after) {
      const ok = await command.after(values, this, this.ctx);
      if (ok === false) return undefined;
    }
    return values;
  }

  heading() { return this.step ? `${this.title} (${this.step})` : this.title; }

  async field(field, values) {
    const { t } = this;
    // Fields without a title in the form (a lone check box, a cell of a grid) say what they are here.
    const label = t(field.label || field.prompt || field.k);
    switch (field.type) {
      case 'hidden': return String((typeof field.def === 'function' ? field.def(this.ctx, values) : field.def) ?? '');
      case 'var': return this.variable(field, label, values);
      case 'dataset': return this.pickOne(label, Object.keys(this.state?.datasets || {}).map(n => ({ label: n })), field);
      case 'model': return this.pickOne(label, (this.state?.models || []).map(m => ({ label: m.name, description: m.cls })), field, this.activeModel);
      case 'models': {
        const picked = await this.pickMany(label, (this.state?.models || []).map(m => ({ label: m.name, description: m.cls })), { min: 2 });
        return picked?.map(p => p.label);
      }
      case 'hclust': return this.pickOne(label, (this.state?.hclusts || []).map(n => ({ label: n })), field);
      // A table of counts: one input box per row, the counts separated by spaces.
      case 'table': {
        const fixed = field.colsExpr ? (await this.query(field.colsExpr(this.ctx))) || [] : null;
        const nr = Number(values[field.rowsOf]) || 2, nc = fixed ? fixed.length : Number(values[field.colsOf]) || 2;
        const width = nc + (field.rhsLabel ? 1 : 0);
        const cells = [], rhs = [];
        for (let r = 1; r <= nr; r++) {
          const heads = fixed ? ` ${[...fixed, ...(field.rhsLabel ? [t(field.rhsLabel)] : [])].join(', ')}` : '';
          const row = await this.text({ label: `${label} ${t('Row')} ${r} (${width})${heads}`, def: '',
            validate: s => { const x = splitList(s); return x.length === width && x.every(isNumericExpression) ? undefined : t('Enter {0} numbers.', width); } });
          if (row === undefined) return undefined;
          const x = splitList(row);
          cells.push(x.slice(0, nc)); if (field.rhsLabel) rhs.push(x[nc]);
        }
        return { rows: cells.map((_, i) => String(i + 1)), cols: fixed || Array.from({ length: nc }, (_, j) => String(j + 1)), cells, rhs };
      }
      // The model formula, typed: left-hand side, then right-hand side (variable names in the prompt).
      case 'formula': {
        const names = (this.vars || []).map(v => v.name).join(', ');
        const lhs = field.hasLhs === false ? '' : await this.text({ label: `${label} — ${t('Left-hand side')} (${names})`, def: '',
          validate: s => s.trim() ? undefined : t('Left-hand side of model empty.') });
        if (lhs === undefined) return undefined;
        const rhs = await this.text({ label: `${label} — ${field.hasLhs === false ? '~' : `${lhs.trim()} ~`} (${names})`, def: '',
          validate: s => s.trim() ? undefined : t('Right-hand side of model empty.') });
        return rhs === undefined ? undefined : { lhs: lhs.trim(), rhs: rhs.trim() };
      }
      case 'name': return this.text({
        label, def: typeof field.def === 'function' ? field.def(this.ctx, values) : field.def,
        validate: v => isSyntactic(v.trim()) ? undefined : t('Enter a valid R name (letters, digits, . and _; not starting with a digit).')
      }).then(v => v?.trim());
      case 'text': return this.text({
        label, def: typeof field.def === 'function' ? field.def(this.ctx, values) : field.def,
        validate: v => field.optional || v.trim() !== '' ? (field.pattern && v.trim() && !field.pattern.test(v) ? t(field.error || 'Invalid value.') : undefined) : t('A value is required.')
      });
      case 'num': return this.text({
        label, def: field.def, validate: v => {
          if (!isNumericExpression(v)) return t('Enter a number.');
          const n = Number(v);
          if (field.int && !Number.isInteger(n)) return t('Enter a whole number.');
          if (field.positive && !(n > 0)) return t('The value must be positive.');
          if (field.min !== undefined && n < field.min) return t('The value must be at least {0}.', field.min);
          if (field.max !== undefined && n > field.max) return t('The value must be at most {0}.', field.max);
          return undefined;
        }
      });
      case 'numlist': return this.text({
        label, def: field.def,
        validate: v => splitList(v).length && splitList(v).every(isNumericExpression) ? undefined : t('Enter numbers separated by commas.')
      }).then(v => v === undefined ? v : splitList(v));
      case 'choice': {
        const choices = typeof field.choices === 'function' ? field.choices(values) : field.choices;
        const items = choices.map(([value, text]) => ({ label: t(text), value }));
        const def = field.defFor ? field.defFor(values) : field.def;
        return this.pickOne(label, items, field, undefined, typeof def === 'string' ? Math.max(0, items.findIndex(i => i.value === def)) : def || 0);
      }
      case 'flags': {
        const items = field.items.map(([key, text, on]) => ({ label: t(text), key, picked: on }));
        const picked = await this.pickMany(label, items, { ...field, min: 0 });
        if (!picked) return undefined;
        const keys = new Set(picked.map(p => p.key));
        return Object.fromEntries(field.items.map(([key]) => [key, keys.has(key)]));
      }
      case 'rlist': {
        const lines = (await this.query(field.of ? field.exprFor(values[field.of], this.ctx) : field.expr(this.ctx), field.timeout)) || [];
        if (!lines.length) { await this.vscode.window.showWarningMessage(t('Nothing to choose from: {0}', label)); return undefined; }
        const items = lines.map(l => { const [name, description] = l.split('\t'); return field.labelColumn === 2 && description ? { label: description, description: name, name } : { label: name, description, name }; });
        if (field.single) { const one = await this.pickOne(label, items.map(i => ({ ...i, value: i.name })), field); return one === undefined ? undefined : [one]; }
        const picked = await this.pickMany(label, items, { ...field, min: field.min ?? 1 });
        return picked?.map(p => p.name);
      }
      case 'matrix': {
        const levels = (await this.query(`levels(as.factor(${this.ctx.dv(values[field.of])}))`)) || [];
        const rows = levels.map(() => []);
        for (let j = 1; j < levels.length; j++) {
          const text = await this.text({ label: `${t('Contrast {0}: one number per level', j)} (${levels.join(', ')})`, def: levels.map(() => '0').join(', '),
            validate: v => v.split(',').length === levels.length && v.split(',').every(x => isNumericExpression(x.trim())) ? undefined : t('Enter {0} numbers separated by commas.', levels.length) });
          if (text === undefined) return undefined;
          text.split(',').forEach((x, i) => rows[i].push(x.trim()));
        }
        return { levels, rows };
      }
      case 'installed': {
        const all = await this.session.query('sort(.packages(all.available = TRUE))');
        const names = (all || []).filter(n => !field.filter || new RegExp(field.filter).test(n));
        if (!names.length) {
          await this.vscode.window.showWarningMessage(t('No packages found.'));
          return undefined;
        }
        const picked = await this.pickMany(label, names.map(n => ({ label: n })), field);
        return picked?.map(p => p.label);
      }
      case 'levelorder': {
        const levels = (await this.query(`levels(as.factor(${this.ctx.dv(values[field.of])}))`)) || [];
        const text = await this.text({ label: `${label} (${t('separated by commas')})`, def: levels.join(', '),
          validate: v => {
            const given = v.split(',').map(s => s.trim()).filter(Boolean);
            return levels.length && (given.length !== levels.length || new Set(given).size !== given.length || given.some(g => !levels.includes(g)))
              ? t('Use each level exactly once.') : undefined;
          } });
        return text === undefined ? undefined : text.split(',').map(s => s.trim()).filter(Boolean);
      }
      case 'renames': {
        const picked = await this.pickMany(label, (this.vars || []).map(v => ({ label: v.name })), { min: 1 });
        if (!picked) return undefined;
        const pairs = [];
        for (const { label: old } of picked) {
          const next = await this.text({ label: t('New name for {0}', old), def: old, validate: v => isSyntactic(v.trim()) ? undefined : t('Enter a valid R name (letters, digits, . and _; not starting with a digit).') });
          if (next === undefined) return undefined;
          if (next.trim() !== old) pairs.push([old, next.trim()]);
        }
        return pairs;
      }
      case 'file': return this.file(field, label);
      case 'dir': return this.dir(field, label);
      default: throw new Error(`Unknown field type ${field.type}`);
    }
  }

  async variable(field, label, values) {
    const { t } = this;
    const taken = new Set((field.exclude || []).flatMap(k => [].concat(values[k] || [])));
    if (!this.vars) return this.manualVariable(field, label);
    const filter = KINDS[field.kind || 'any'];
    const candidates = this.vars.filter(v => filter(v) && !taken.has(v.name));
    const needed = field.multi ? field.min ?? 1 : (field.optional ? 0 : 1);
    if (candidates.length < needed) {
      await this.vscode.window.showWarningMessage(t(KINDMESSAGE[field.kind || 'any'], needed));
      return undefined;
    }
    const items = candidates.map(v => ({ label: v.name, description: describe(v, t), name: v.name }));
    if (field.multi) {
      const picked = await this.pickMany(label, items, field);
      return picked?.map(p => p.name);
    }
    if (field.optional) items.unshift({ label: t('(none)'), name: NONE });
    const chosen = await this.pickOne(label, items, field);
    return chosen === undefined ? undefined : (chosen?.name ?? chosen);
  }

  async manualVariable(field, label) {
    const { t } = this;
    const text = await this.text({
      label: `${label} — ${t('R did not answer; type variable names separated by commas')}`, def: '',
      validate: v => field.optional || v.trim() ? undefined : t('A value is required.')
    });
    if (text === undefined) return undefined;
    const names = text.split(',').map(s => s.trim()).filter(Boolean);
    if (!names.length) return field.multi ? [] : NONE;
    return field.multi ? names : names[0];
  }

  async pickOne(label, items, field, preferred, defIndex = 0) {
    const { t } = this;
    if (!items.length) {
      await this.vscode.window.showWarningMessage(t('Nothing to choose from: {0}', label));
      return undefined;
    }
    const ordered = items.slice();
    const favourite = ordered.findIndex(i => i.label === preferred);
    const start = favourite >= 0 ? favourite : defIndex;
    if (start > 0 && start < ordered.length) ordered.unshift(...ordered.splice(start, 1));
    const picked = await this.vscode.window.showQuickPick(ordered, {
      title: this.heading(), placeHolder: label, ignoreFocusOut: true, matchOnDescription: true
    });
    if (!picked) return undefined;
    return 'value' in picked ? picked.value : (picked.name === NONE ? NONE : picked.label);
  }

  async pickMany(label, items, field) {
    const { t } = this;
    const min = field.min ?? 1;
    for (;;) {
      const picked = await this.vscode.window.showQuickPick(items.map(i => ({ ...i })), {
        title: this.heading(), placeHolder: min > 1 ? `${label} — ${t('pick at least {0}', min)}` : label,
        canPickMany: true, ignoreFocusOut: true, matchOnDescription: true
      });
      if (!picked) return undefined;
      if (picked.length >= min && (!field.max || picked.length <= field.max) && !(field.minOrNone && picked.length > 0 && picked.length < field.minOrNone)) return picked;
      await this.vscode.window.showWarningMessage(field.max && picked.length > field.max
        ? t('Pick at most {0}.', field.max) : t('Pick at least {0}.', Math.max(min, field.minOrNone || 0)));
    }
  }

  text({ label, def, validate }) {
    return this.vscode.window.showInputBox({
      title: this.heading(), prompt: label, value: def === undefined ? '' : String(def),
      ignoreFocusOut: true, validateInput: validate
    });
  }

  async file(field, label) {
    const { window, workspace, Uri } = this.vscode;
    const filters = field.filters ? Object.fromEntries(Object.entries(field.filters).map(([k, v]) => [this.t(k), v])) : undefined;
    const base = workspace.workspaceFolders?.[0]?.uri;
    const picked = field.mode === 'save'
      ? await window.showSaveDialog({ title: label, filters, defaultUri: base && Uri.joinPath(base, field.def || '') })
      : (await window.showOpenDialog({ title: label, filters, canSelectMany: false, defaultUri: base }))?.[0];
    return picked?.fsPath;
  }

  async dir(field, label) {
    const picked = await this.vscode.window.showOpenDialog({
      title: label, canSelectFolders: true, canSelectFiles: false, canSelectMany: false,
      defaultUri: this.vscode.workspace.workspaceFolders?.[0]?.uri
    });
    return picked?.[0]?.fsPath;
  }

  // For commands that need to ask more after the declarative fields.
  pick(label, items, many = false) {
    return many ? this.pickMany(label, items, { min: 1 }) : this.pickOne(label, items, {});
  }
  query(expression, timeout) { return this.session.query(expression, timeout); }
}

const KINDMESSAGE = {
  numeric: 'This command needs {0} numeric variable(s) in the active data set.',
  factor: 'This command needs {0} factor variable(s) in the active data set.',
  twolevel: 'This command needs {0} two-level factor variable(s) in the active data set.',
  discrete: 'This command needs {0} discrete numeric variable(s) in the active data set.',
  character: 'This command needs {0} character variable(s) in the active data set.',
  realfactor: 'This command needs {0} factor variable(s) in the active data set.',
  nominal: 'This command needs {0} variable(s) in the active data set.',
  ordinal: 'This command needs {0} variable(s) in the active data set.',
  other: 'This command needs {0} variable(s) in the active data set.',
  any: 'This command needs {0} variable(s) in the active data set.'
};

function describe(v, t) {
  if (FACTORLIKE.includes(v.kind) && v.levels) return `${v.kind} · ${v.levels} ${t('levels')}`;
  return v.kind;
}

module.exports = { Dialog, NONE, KINDS, describe, FACTORLIKE };

  };
  __modules["vendor/rcmdr/lib/formmodel.js"] = function(require, module, exports, __filename, __dirname) {
// The logic of the single-window form, independent of VS Code so it can be tested:
// initial values, which fields are visible, the lists each field offers, validation
// and conversion of what the form holds into the values the commands expect.
const { isNumericExpression, splitList, isSyntactic } = require('./rhelpers');
const { KINDS, describe } = require('./dialog');

// Rank of a small matrix (Gaussian elimination), to check contrasts are independent.
function rank(rows) {
  const m = rows.map(r => r.slice());
  let rk = 0;
  for (let c = 0; c < (m[0] || []).length && rk < m.length; c++) {
    let pivot = rk;
    for (let r = rk + 1; r < m.length; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
    if (Math.abs(m[pivot][c]) < 1e-9) continue;
    [m[rk], m[pivot]] = [m[pivot], m[rk]];
    for (let r = rk + 1; r < m.length; r++) {
      const f = m[r][c] / m[rk][c];
      for (let k = c; k < m[r].length; k++) m[r][k] -= f * m[rk][k];
    }
    rk++;
  }
  return rk;
}

const evalDefault = (def, ctx, values) => {
  if (typeof def !== 'function') return def;
  try { return def(ctx, values); } catch { return ''; }
};
const names = text => String(text || '').split(',').map(s => s.trim()).filter(Boolean);

// env: { t, state, vars, activeModel, ctx, extra }
function items(field, values, env) {
  const { state } = env;
  switch (field.type) {
    case 'var': {
      if (!env.vars) return null; // R did not answer: free text instead of a list
      const taken = new Set((field.exclude || []).flatMap(k => [].concat(values[k] || [])));
      return env.vars.filter(v => KINDS[field.kind || 'any'](v) && !taken.has(v.name))
        .map(v => ({ value: v.name, label: v.name, description: describe(v, env.t) }));
    }
    case 'dataset': return Object.keys(state?.datasets || {}).map(n => ({ value: n, label: n, description: `${state.datasets[n].rows} × ${state.datasets[n].columns}` }));
    case 'model': case 'models': return (state?.models || []).map(m => ({ value: m.name, label: m.name, description: m.cls }));
    case 'hclust': return (state?.hclusts || []).map(n => ({ value: n, label: n }));
    case 'renames': return env.vars ? env.vars.map(v => ({ value: v.name, label: v.name })) : null;
    // Lines coming from R are "value" or "value<TAB>description". With labelColumn 2 the text shown is the
    // second column and the value (e.g. a URL) is the description, as in the mirror lists of R's own GUIs.
    case 'installed': case 'rlist': return field.of ? [] : (env.extra?.[field.k] || []).map(line => {
      const [value, description] = String(line).split('\t');
      return field.labelColumn === 2 && description ? { value, label: description, description: value } : { value, label: value, description };
    });
    // The variables of a model formula, marked "[factor]" as in Rcmdr.
    case 'formula': return env.vars ? env.vars.map(v => ({ value: v.name, label: ['factor', 'ordered', 'character', 'logical'].includes(v.kind) ? `${v.name} [${env.t('factor')}]` : v.name })) : [];
    case 'choice': {
      const choices = typeof field.choices === 'function' ? field.choices(values) : field.choices;
      return choices.map(([value, text]) => ({ value, label: env.t(text) }));
    }
    default: return undefined;
  }
}

// One field's raw form value as the value commands receive.
function convert(f, v) {
  switch (f.type) {
    case 'var':
      return f.multi ? (Array.isArray(v) ? v : names(v)) : (Array.isArray(v) ? v[0] : String(v || '').trim()) || undefined;
    case 'models': case 'installed': case 'rlist': return Array.isArray(v) ? v : (v ? [v] : []);
    case 'name': return String(v || '').trim();
    case 'numlist': return splitList(String(v || ''));
    // Table fields hold {row: typed text}. A level order becomes the level names
    // sorted by the position typed next to each; renames become [old, new] pairs.
    // A coefficient matrix is held as [[row name, [cells]], ...] to keep the rows in order.
    case 'matrix': return { levels: (v || []).map(r => r[0]), rows: (v || []).map(r => r[1].map(x => String(x).trim())) };
    case 'levelorder': return Object.entries(v || {}).sort((a, b) => Number(a[1]) - Number(b[1])).map(e => e[0]);
    case 'renames': return Object.entries(v || {}).map(([o, n]) => [o, String(n).trim()]).filter(([o, n]) => n && n !== o);
    case 'flags': return Object.fromEntries(f.items.map(([key]) => [key, Boolean(v?.[key])]));
    case 'formula': return { lhs: String(v?.lhs ?? '').trim(), rhs: String(v?.rhs ?? '').trim() };
    case 'table': return { rows: (v?.rows || []).map(x => String(x).trim()), cols: (v?.cols || []).map(x => String(x).trim()), cells: (v?.cells || []).map(r => r.map(x => String(x).trim())), rhs: (v?.rhs || []).map(x => String(x).trim()) };
    default: return v === undefined || v === null ? '' : String(v);
  }
}

// Values of the fields that are visible, in order (a field's `when` sees the
// values of the fields before it).
function normalize(fields, raw) {
  const values = {};
  for (const f of fields) {
    if (f.type === 'note' || (f.when && !f.when(values))) continue;
    values[f.k] = convert(f, raw[f.k]);
  }
  return values;
}

function initial(fields, env) {
  const raw = {};
  for (const f of fields) {
    const values = normalize(fields, raw);
    switch (f.type) {
      case 'var': raw[f.k] = f.multi ? [] : ''; break;
      case 'models': case 'installed': raw[f.k] = []; break;
      case 'rlist': raw[f.k] = f.selectAll ? (items(f, {}, env) || []).map(i => i.value) : f.selectFirst ? (items(f, {}, env) || []).slice(0, 1).map(i => i.value) : f.selectN ? (items(f, {}, env) || []).slice(0, f.selectN).map(i => i.value) : []; break;
      case 'matrix': raw[f.k] = []; break;
      case 'model': raw[f.k] = (items(f, values, env) || []).some(i => i.value === env.activeModel) ? env.activeModel : ''; break;
      case 'dataset': case 'hclust': case 'file': case 'dir': raw[f.k] = ''; break;
      case 'levelorder': case 'renames': raw[f.k] = {}; break;
      case 'name': case 'text': raw[f.k] = String(evalDefault(f.def, env.ctx, values) ?? ''); break;
      // Not shown: a value from the context (e.g. the active model's class) that other fields' `when` can use.
      case 'hidden': raw[f.k] = String(evalDefault(f.def, env.ctx, values) ?? ''); break;
      case 'num': case 'numlist': raw[f.k] = String(f.def ?? ''); break;
      case 'choice': { const list = items(f, values, env); const def = f.defFor ? f.defFor(values) : f.def; raw[f.k] = (typeof def === 'string' ? list.find(i => i.value === def) : list[def || 0])?.value ?? list[0]?.value; break; }
      case 'table': raw[f.k] = { rows: [], cols: [], cells: [] }; break;
      case 'flags': raw[f.k] = Object.fromEntries(f.items.map(([key, , on]) => [key, Boolean(on)])); break;
      case 'formula': raw[f.k] = { lhs: '', rhs: '' }; break;
      default: raw[f.k] = '';
    }
  }
  return raw;
}

// What each field should look like for the current values.
function layout(fields, raw, env, dirty = {}) {
  const values = normalize(fields, raw);
  const before = {};
  return fields.map(f => {
    const visible = !f.when || Boolean(f.when(before));
    if (visible) before[f.k] = convert(f, raw[f.k]);
    const list = visible ? items(f, values, env) : undefined;
    const out = { k: f.k, visible, items: list };
    if ((f.type === 'levelorder' || f.type === 'matrix') && visible) out.rowsFor = before[f.of] || undefined;
    // A list that depends on another field (the objects inside the chosen file) is filled in by the form.
    if (f.type === 'rlist' && f.of && visible) out.listFor = String(before[f.of] || '');
    // A grid of counts sized by two other fields (Rcmdr's "Enter Two-Way Table").
    if (f.type === 'table' && visible) {
      const cols = f.colsExpr ? env.extra?.[f.k] || [] : null;
      out.dims = [Number(before[f.rowsOf]) || (f.rowsOf ? 2 : 1), cols ? cols.length : Number(before[f.colsOf]) || 2];
      if (cols) out.colNames = cols;
    }
    // When the choices change (a GLM's links after its family) the default comes back: defFor, or the first one.
    if (f.type === 'choice' && list && !list.some(i => i.value === raw[f.k])) out.set = (f.defFor && f.defFor(before)) || list[0]?.value;
    if ((f.type === 'name' || f.type === 'text') && typeof f.def === 'function' && !dirty[f.k]) out.set = String(evalDefault(f.def, env.ctx, values) ?? '');
    if (Array.isArray(list) && !(f.type === 'rlist' && f.of) && ['var', 'model', 'models', 'installed', 'rlist', 'dataset', 'hclust'].includes(f.type)) {
      const have = new Set(list.map(i => i.value));
      const current = raw[f.k];
      const kept = Array.isArray(current) ? current.filter(x => have.has(x)) : (have.has(current) ? current : '');
      if (JSON.stringify(kept) !== JSON.stringify(current)) out.set = kept;
    }
    return out;
  });
}

function validate(fields, raw, env) {
  const { t } = env;
  const errors = {};
  const values = {};
  for (const f of fields) {
    if (f.when && !f.when(values)) continue;
    const v = convert(f, raw[f.k]);
    values[f.k] = v;
    const fail = message => { errors[f.k] = t(message); };
    const need = f.optional ? 0 : 1;
    switch (f.type) {
      case 'var':
        if (f.multi) {
          const min = f.min ?? 1;
          if (v.length < min) errors[f.k] = t('Pick at least {0}.', min);
          else if (f.minOrNone && v.length > 0 && v.length < f.minOrNone) errors[f.k] = t('Pick at least {0}.', f.minOrNone);
          else if (f.max && v.length > f.max) errors[f.k] = t('Pick at most {0}.', f.max);
        } else if (!v && need) fail('Pick one.');
        break;
      case 'dataset': case 'model': case 'hclust': if (!v) fail('Pick one.'); break;
      case 'rlist':
        if (v.length < (f.min ?? 1)) errors[f.k] = t('Pick at least {0}.', f.min ?? 1);
        else if (f.max && v.length > f.max) errors[f.k] = t('Pick at most {0}.', f.max);
        break;
      case 'matrix': {
        const n = v.levels.length;
        if (!n) { fail('Pick a factor first.'); break; }
        const cells = v.rows.flat();
        if (cells.some(x => !isNumericExpression(x))) { fail('Enter numbers in every cell.'); break; }
        const numeric = v.rows.map(r => r.map(Number));
        if (rank(numeric.map(r => [1, ...r])) < n) fail('The contrast matrix is not of full column rank.');
        break;
      }
      case 'models': if (v.length < 2) errors[f.k] = t('Pick at least {0}.', 2); break;
      case 'installed': if (v.length < 1) errors[f.k] = t('Pick at least {0}.', 1); break;
      case 'name': if (!isSyntactic(v)) fail('Enter a valid R name (letters, digits, . and _; not starting with a digit).'); break;
      case 'text':
        if (!f.optional && !v.trim()) fail('A value is required.');
        else if (f.pattern && v.trim() && !f.pattern.test(v)) errors[f.k] = t(f.error || 'Invalid value.');
        break;
      case 'num': {
        const text = raw[f.k];
        if (!isNumericExpression(String(text))) { fail('Enter a number.'); break; }
        const n = Number(text);
        if (f.int && !Number.isInteger(n)) fail('Enter a whole number.');
        else if (f.positive && !(n > 0)) fail('The value must be positive.');
        else if (f.min !== undefined && n < f.min) errors[f.k] = t('The value must be at least {0}.', f.min);
        else if (f.max !== undefined && n > f.max) errors[f.k] = t('The value must be at most {0}.', f.max);
        break;
      }
      case 'levelorder': {
        const positions = Object.values(raw[f.k] || {}).map(Number);
        const n = positions.length;
        if (!n) fail('Pick a factor first.');
        else if (positions.some(x => !Number.isInteger(x)) || new Set(positions).size !== n || Math.min(...positions) < 1 || Math.max(...positions) > n) {
          errors[f.k] = t('Use each number from 1 to {0} exactly once.', n);
        }
        break;
      }
      case 'renames': {
        if (!v.length) { fail('Change at least one name.'); break; }
        const final = new Set(Object.keys(raw[f.k] || {}));
        for (const [o, n] of v) { final.delete(o); if (!isSyntactic(n)) { errors[f.k] = t('Not a valid R name: {0}', n); break; } }
        if (!errors[f.k]) {
          const used = new Set(final);
          for (const [, n] of v) { if (used.has(n)) { errors[f.k] = t('Variable names are not unique: {0}', n); break; } used.add(n); }
        }
        break;
      }
      case 'numlist': if (!v.length || !v.every(isNumericExpression)) fail('Enter numbers separated by commas.'); break;
      case 'formula':
        if (f.hasLhs !== false && !v.lhs) fail('Left-hand side of model empty.');
        else if (!v.rhs && !f.optional) fail('Right-hand side of model empty.');
        break;
      case 'table':
        if ([...v.cells.flat(), ...v.rhs].some(x => !isNumericExpression(x))) fail('Enter numbers in every cell.');
        else if (new Set(v.rows).size !== v.rows.length) fail('Row names are not unique.');
        else if (new Set(v.cols).size !== v.cols.length) fail('Column names are not unique.');
        break;
      case 'file': case 'dir': if (!v) fail('Choose a location.'); break;
      default: break;
    }
  }
  return errors;
}

module.exports = { rank, items, convert, normalize, initial, layout, validate, evalDefault };

  };
  __modules["vendor/rcmdr/lib/i18n.js"] = function(require, module, exports, __filename, __dirname) {
const es = require('../i18n/es.json');

let language = 'en';
function setLanguage(value) { language = value === 'es' ? 'es' : 'en'; }
function resolveLanguage(setting, displayLanguage) {
  if (setting === 'es' || setting === 'en') return setting;
  return String(displayLanguage || '').toLowerCase().startsWith('es') ? 'es' : 'en';
}
// Translates an English UI string; {0}, {1} are replaced by the extra arguments.
function t(text, ...args) {
  const translated = language === 'es' && es[text] ? es[text] : text;
  return translated.replace(/\{(\d+)\}/g, (match, i) => args[i] ?? match);
}
const getLanguage = () => language;
module.exports = { t, setLanguage, resolveLanguage, getLanguage };

  };
  __modules["vendor/rcmdr/lib/report.js"] = function(require, module, exports, __filename, __dirname) {
// R Markdown and knitr documents that grow as menu commands run (Rcmdr's "Edit R Markdown document" /
// "Edit knitr document"): the starting template, one block per command, and removing the last block or title.
const KINDS = {
  rmd: { ext: 'Rmd', language: 'rmd' },
  rnw: { ext: 'Rnw', language: 'latex' }
};

const RMD_HEADER = [
  '---', 'title: "Replace with Main Title"', 'author: "Your Name"', 'date: "AUTOMATIC"', '---', '',
  '```{r echo=FALSE}', '# include this code chunk as-is to set options',
  'knitr::opts_chunk$set(comment=NA, prompt=TRUE, out.width=750, fig.height=8, fig.width=8)',
  'library(Rcmdr)', 'library(car)', 'library(RcmdrMisc)', '```', '', ''].join('\n');
const RNW_HEADER = [
  '\\documentclass[11pt]{article}', '\\usepackage[margin=1in]{geometry}', '\\begin{document}', '',
  '\\title{Replace with Main Title}', '\\author{Your Name}', '\\maketitle', '',
  '<<echo=FALSE>>=', '# include this code chunk as-is to set options',
  'knitr::opts_chunk$set(comment=NA, prompt=TRUE, fig.height=5, fig.width=5)',
  'library(Rcmdr)', 'library(car)', 'library(RcmdrMisc)', '@', '', ''].join('\n');
const RNW_FOOTER = '\\end{document}\n';

const template = kind => (kind === 'rnw' ? RNW_HEADER + RNW_FOOTER : RMD_HEADER);

// Commands that need the mouse on an rgl window cannot be knitted, so they stay out of the document (as in Rcmdr).
const interactive = code => /method\s*=\s*['"]identify['"]/.test(code);

// The text added for one command: a section title and its code block.
function block(kind, title, code) {
  if (interactive(code)) return '';
  const webgl = /\blibrary\(rgl\)|\b(scatter3d|crPlot3d|avPlot3d)\(/.test(code);
  if (kind === 'rnw') return `\\subsection*{${title}}\n\n<<${webgl ? 'webgl=TRUE' : ''}>>=\n${code}\n@\n\n`;
  return `### ${title}\n\n\`\`\`{r${webgl ? ', webgl=TRUE' : ''}}\n${code}\n\`\`\`\n\n`;
}

// Adds a block at the end of the document text (before \end{document} in knitr documents).
function append(kind, text, title, code) {
  const added = block(kind, title, code);
  if (!added) return text;
  if (kind === 'rnw') {
    const end = text.lastIndexOf('\\end{document}');
    if (end >= 0) return text.slice(0, end).replace(/\n*$/, '\n\n') + added + text.slice(end);
  }
  return text.replace(/\n*$/, '\n\n') + added;
}

// The start of the last code block (and the index just after it), or undefined.
function lastBlock(kind, text) {
  const open = kind === 'rnw' ? /^<<[^\n]*>>=[ \t]*$/gm : /^```\{r[^\n]*\}[ \t]*$/gm;
  const close = kind === 'rnw' ? /^@[ \t]*$/m : /^```[ \t]*$/m;
  let start;
  for (let m; (m = open.exec(text));) start = m.index;
  if (start === undefined) return undefined;
  const rest = text.slice(start).replace(/^[^\n]*\n/, '');
  const m = close.exec(rest);
  const lineEnd = text.slice(start).indexOf('\n') + 1;
  return { start, end: m ? start + lineEnd + m.index + m[0].length : text.length };
}

// Removes the last command block, and the section title just before it when nothing else is between them.
function removeLastBlock(kind, text) {
  const found = lastBlock(kind, text);
  if (!found) return text;
  let start = found.start;
  // The section title written just before the block goes with it.
  const before = text.slice(0, start).replace(/\s+$/, '');
  const lineStart = before.lastIndexOf('\n') + 1;
  if ((kind === 'rnw' ? /^\\subsection\*\{/ : /^###/).test(before.slice(lineStart))) start = lineStart;
  const after = text.slice(found.end).replace(/^\n+/, '');
  return (text.slice(0, start).replace(/\n*$/, '\n\n') + after).replace(/^\n+$/, '');
}

// Removes the last section title line.
function removeLastTitle(kind, text) {
  const re = kind === 'rnw' ? /^\\(?:sub)*section\*?\{[^\n]*\}[ \t]*\n?/gm : /^#{1,6} [^\n]*\n?/gm;
  let last;
  const code = kind === 'rnw' ? null : /^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm;
  const spans = [];
  if (code) for (let m; (m = code.exec(text));) spans.push([m.index, m.index + m[0].length]);
  for (let m; (m = re.exec(text));) {
    if (!spans.some(([a, b]) => m.index >= a && m.index < b)) last = m; // a # comment inside a code block is not a title
  }
  if (!last) return text;
  return text.slice(0, last.index) + text.slice(last.index + last[0].length).replace(/^\n/, '');
}

module.exports = { KINDS, template, block, append, removeLastBlock, removeLastTitle, interactive };

  };
  __modules["vendor/rcmdr/lib/rhelpers.js"] = function(require, module, exports, __filename, __dirname) {
// Helpers for generating R source text.
const reserved = new Set(['if', 'else', 'repeat', 'while', 'function', 'for', 'next', 'break',
  'TRUE', 'FALSE', 'NULL', 'Inf', 'NaN', 'NA', 'in']);

const isSyntactic = name => /^([A-Za-z]|\.(?![0-9]))[A-Za-z0-9._]*$/.test(name) && !reserved.has(name);
const S = name => isSyntactic(name) ? name : '`' + name.replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`';
const rs = value => JSON.stringify(String(value));
const rc = values => values.length === 1 ? rs(values[0]) : `c(${values.map(rs).join(', ')})`;
const rbool = value => value ? 'TRUE' : 'FALSE';

const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const EXPRESSION = /^[-+*/^().\d\seEpiInf]+$/; // arithmetic only, e.g. 1/6 or 2*pi
const isNumber = text => NUMBER.test(text.trim());
const isNumericExpression = text => text.trim() !== '' && (isNumber(text) || EXPRESSION.test(text.trim()));
const splitList = text => text.split(/[,;\s]+/).map(item => item.trim()).filter(Boolean);
const rnums = items => items.length === 1 ? items[0] : `c(${items.join(', ')})`;

// Values typed by the user become numeric when every item is a number.
function typedVector(text) {
  const items = text.split(/[,;\n]+/).map(item => item.trim()).filter(item => item !== '');
  const numeric = items.every(item => isNumber(item) || item === 'NA');
  return {
    count: items.length,
    code: `c(${items.map(item => numeric || item === 'NA' ? item : rs(item)).join(', ')})`
  };
}

// Builds helpers bound to the dataset the command works on.
function context(ds, state = {}) {
  const objects = new Set(state.objects || []);
  const fresh = prefix => {
    let n = 1;
    while (objects.has(`${prefix}.${n}`)) n++;
    return `${prefix}.${n}`;
  };
  return {
    ds,
    dv: name => `${ds}$${S(name)}`,
    cols: names => `${ds}[, ${rc(names)}, drop = FALSE]`,
    rhs: (names, sep = ' + ') => names.map(S).join(sep),
    fresh,
    objects,
    S, rs, rc, rbool, rnums
  };
}

module.exports = { S, rs, rc, rbool, rnums, isNumber, isNumericExpression, splitList, typedVector, context, isSyntactic };

  };
  __modules["vendor/rcmdr/data/commands.json"] = function(_req, module) { module.exports = {
	"selectActiveDataSet": {
		"label": "Select active data set..."
	},
	"editDataSet": {
		"label": "Edit data set"
	},
	"viewDataSet": {
		"label": "View data set"
	},
	"selectActiveModel": {
		"label": "Select active model..."
	},
	"Setwd": {
		"label": "Change working directory..."
	},
	"loadLog": {
		"label": "Open script file..."
	},
	"saveLog": {
		"label": "Save script..."
	},
	"saveLogAs": {
		"label": "Save script as..."
	},
	"loadRmd": {
		"label": "Open R Markdown file..."
	},
	"loadRnw": {
		"label": "Open knitr file..."
	},
	"saveRmd": {
		"label": "Save R Markdown file..."
	},
	"saveRnw": {
		"label": "Save knitr file..."
	},
	"saveRmdAs": {
		"label": "Save R Markdown file as..."
	},
	"saveRnwAs": {
		"label": "Save knitr file as..."
	},
	"saveOutput": {
		"label": "Save output..."
	},
	"saveOutputAs": {
		"label": "Save output as..."
	},
	"saveWorkspace": {
		"label": "Save R workspace..."
	},
	"saveWorkspaceAs": {
		"label": "Save R workspace as..."
	},
	"closeCommanderAndR": {
		"label": "From Commander and R"
	},
	"restartCommander": {
		"label": "Restart the Commander"
	},
	"editMarkdown": {
		"label": "Edit R Markdown document"
	},
	"editKnitr": {
		"label": "Edit knitr document"
	},
	"removeLastRmdBlock": {
		"label": "Remove last Markdown command block"
	},
	"removeLastRmdSection": {
		"label": "Remove last Markdown section title"
	},
	"removeLastRnwBlock": {
		"label": "Remove last knitr command block"
	},
	"onCut": {
		"label": "Cut"
	},
	"onCopy": {
		"label": "Copy"
	},
	"onPaste": {
		"label": "Paste"
	},
	"onDelete": {
		"label": "Delete"
	},
	"onFind": {
		"label": "Find..."
	},
	"onSelectAll": {
		"label": "Select all"
	},
	"onUndo": {
		"label": "Undo"
	},
	"onRedo": {
		"label": "Redo"
	},
	"onClear": {
		"label": "Clear window"
	},
	"newDataSet": {
		"label": "New data set..."
	},
	"loadDataSet": {
		"label": "Load data set..."
	},
	"mergeDataSets": {
		"label": "Merge data sets..."
	},
	"readDataSet": {
		"label": "from text file, clipboard, or URL..."
	},
	"importSPSS": {
		"label": "from SPSS data set..."
	},
	"importSAS": {
		"label": "from SAS xport file..."
	},
	"importSASb7dat": {
		"label": "from SAS b7dat file..."
	},
	"importMinitab": {
		"label": "from Minitab data set..."
	},
	"importSTATA": {
		"label": "from STATA data set..."
	},
	"importExcel": {
		"label": "from Excel file..."
	},
	"listDataSetsInPackages": {
		"label": "List data sets in packages"
	},
	"readDataFromPackage": {
		"label": "Read data set from an attached package..."
	},
	"viewData": {
		"label": "View data..."
	},
	"refreshActiveDataSet": {
		"label": "Refresh active data set"
	},
	"helpDataSet": {
		"label": "Help on active data set (if available)"
	},
	"variablesDataSet": {
		"label": "Variables in active data set"
	},
	"setCaseNames": {
		"label": "Set case names..."
	},
	"subsetDataSet": {
		"label": "Subset active data set..."
	},
	"sortDataSet": {
		"label": "Sort active data set..."
	},
	"Aggregate": {
		"label": "Aggregate variables in active data set..."
	},
	"SelectRows": {
		"label": "Select row(s) from active data set..."
	},
	"RemoveRows": {
		"label": "Remove row(s) from active data set..."
	},
	"Stack": {
		"label": "Stack variables in active data set..."
	},
	"filterNA": {
		"label": "Remove cases with missing data..."
	},
	"reshapeLong2Wide": {
		"label": "Reshape data set from long to wide format..."
	},
	"reshapeWide2Long": {
		"label": "Reshape data set from wide to long format..."
	},
	"convertStrings2Factors": {
		"label": "Convert all character variables to factors"
	},
	"saveDataSet": {
		"label": "Save active data set..."
	},
	"exportDataSet": {
		"label": "Export active data set..."
	},
	"editDataValue": {
		"label": "Edit one value..."
	},
	"RecodeDialog": {
		"label": "Recode variables..."
	},
	"Compute": {
		"label": "Compute new variable..."
	},
	"addObsNumbers": {
		"label": "Add observation numbers to data set"
	},
	"standardize": {
		"label": "Standardize variables..."
	},
	"numericToFactor": {
		"label": "Convert numeric variables to factors..."
	},
	"characterToFactor": {
		"label": "Convert character variables to factors..."
	},
	"binVariable": {
		"label": "Bin numeric variable..."
	},
	"reorderFactor": {
		"label": "Reorder factor levels..."
	},
	"dropUnusedFactorLevels": {
		"label": "Drop unused factor levels..."
	},
	"setContrasts": {
		"label": "Define contrasts for a factor..."
	},
	"renameVariables": {
		"label": "Rename variables..."
	},
	"deleteVariable": {
		"label": "Delete variables from data set ..."
	},
	"summarizeDataSet": {
		"label": "Active data set"
	},
	"numericalSummaries": {
		"label": "Numerical summaries..."
	},
	"frequencyDistribution": {
		"label": "Frequency distributions..."
	},
	"countMissing": {
		"label": "Count missing observations"
	},
	"statisticsTable": {
		"label": "Table of statistics..."
	},
	"correlationMatrix": {
		"label": "Correlation matrix..."
	},
	"correlationTest": {
		"label": "Correlation test..."
	},
	"NormalityTest": {
		"label": "Test of normality..."
	},
	"transformVariables": {
		"label": "Transform toward normality..."
	},
	"twoWayTable": {
		"label": "Two-way table..."
	},
	"twoWayTableFromCounts": {
		"label": "Two-way table from counts..."
	},
	"multiWayTable": {
		"label": "Multi-way table..."
	},
	"enterTable": {
		"label": "Enter and analyze two-way table..."
	},
	"singleSampleTTest": {
		"label": "Single-sample t-test..."
	},
	"independentSamplesTTest": {
		"label": "Independent samples t-test..."
	},
	"pairedTTest": {
		"label": "Paired t-test..."
	},
	"oneWayAnova": {
		"label": "One-way ANOVA..."
	},
	"multiWayAnova": {
		"label": "Multi-way ANOVA..."
	},
	"oneWayRepeatedMeasures": {
		"label": "One-factor repeated-measures ANOVA/ANCOVA..."
	},
	"twoWayRepeatedMeasures": {
		"label": "Two-factor repeated-measures ANOVA/ANCOVA..."
	},
	"oneWayAnovaRE": {
		"label": "One-Way ANOVA with random effects..."
	},
	"singleProportionTest": {
		"label": "Single-sample proportion test..."
	},
	"twoSampleProportionsTest": {
		"label": "Two-sample proportions test..."
	},
	"twoVariancesFTest": {
		"label": "Two-variances F-test..."
	},
	"BartlettTest": {
		"label": "Bartlett's test..."
	},
	"LeveneTest": {
		"label": "Levene's test..."
	},
	"twoSampleWilcoxonTest": {
		"label": "Two-sample Wilcoxon test..."
	},
	"onesampleWilcoxonTest": {
		"label": "Single-sample Wilcoxon test..."
	},
	"pairedWilcoxonTest": {
		"label": "Paired-samples Wilcoxon test..."
	},
	"KruskalWallisTest": {
		"label": "Kruskal-Wallis test..."
	},
	"FriedmanTest": {
		"label": "Friedman rank-sum test..."
	},
	"randomnessFTest": {
		"label": "Randomness test for two level factor..."
	},
	"randomnessNTest": {
		"label": "Randomness test for numeric variable..."
	},
	"Reliability": {
		"label": "Scale reliability..."
	},
	"principalComponents": {
		"label": "Principal-components analysis..."
	},
	"factorAnalysis": {
		"label": "Factor analysis..."
	},
	"CFA": {
		"label": "Confirmatory factor analysis..."
	},
	"kmeansClustering": {
		"label": "k-means cluster analysis..."
	},
	"hierarchicalCluster": {
		"label": "Hierarchical cluster analysis..."
	},
	"hclustSummary": {
		"label": "Summarize hierarchical clustering..."
	},
	"appendHclustGroup": {
		"label": "Add hierarchical clustering to data set..."
	},
	"linearRegressionModel": {
		"label": "Linear regression..."
	},
	"linearModel": {
		"label": "Linear model..."
	},
	"generalizedLinearModel": {
		"label": "Generalized linear model..."
	},
	"multinomialLogitModel": {
		"label": "Multinomial logit model..."
	},
	"ordinalRegressionModel": {
		"label": "Ordinal regression model..."
	},
	"linearMixedModel": {
		"label": "Linear mixed model..."
	},
	"generalizedLinearMixedModel": {
		"label": "Generalized linear mixed model..."
	},
	"setPalette": {
		"label": "Color palette..."
	},
	"indexPlot": {
		"label": "Index plot..."
	},
	"DotPlot": {
		"label": "Dot plot..."
	},
	"Histogram": {
		"label": "Histogram..."
	},
	"DiscretePlot": {
		"label": "Plot discrete numeric variable..."
	},
	"DensityPlot": {
		"label": "Density estimate..."
	},
	"stemAndLeaf": {
		"label": "Stem-and-leaf display..."
	},
	"boxPlot": {
		"label": "Boxplot..."
	},
	"QQPlot": {
		"label": "Quantile-comparison plot..."
	},
	"Symbox": {
		"label": "Symmetry boxplot..."
	},
	"scatterPlot": {
		"label": "Scatterplot..."
	},
	"scatterPlotMatrix": {
		"label": "Scatterplot matrix..."
	},
	"linePlot": {
		"label": "Line graph..."
	},
	"Xyplot": {
		"label": "XY conditioning plot..."
	},
	"PlotMeans": {
		"label": "Plot of means..."
	},
	"stripChart": {
		"label": "Strip chart..."
	},
	"barGraph": {
		"label": "Bar graph..."
	},
	"pieChart": {
		"label": "Pie chart..."
	},
	"Scatter3D": {
		"label": "3D scatterplot..."
	},
	"Identify3D": {
		"label": "Identify observations with mouse"
	},
	"saveRglGraph": {
		"label": "Save graph to file"
	},
	"saveBitmap": {
		"label": "as bitmap..."
	},
	"savePDF": {
		"label": "as PDF/Postscript/EPS..."
	},
	"saveRglGraph@2": {
		"label": "3D RGL graph...",
		"target": "saveRglGraph"
	},
	"summarizeModel": {
		"label": "Summarize model"
	},
	"compareCoefficients": {
		"label": "Compare model coefficients..."
	},
	"addObservationStatistics": {
		"label": "Add observation statistics to data..."
	},
	"aic": {
		"label": "Akaike Information Criterion (AIC)"
	},
	"bic": {
		"label": "Bayesian Information Criterion (BIC)"
	},
	"stepwiseRegression": {
		"label": "Stepwise model selection..."
	},
	"subsetRegression": {
		"label": "Subset model selection..."
	},
	"confidenceIntervals": {
		"label": "Confidence intervals..."
	},
	"Bootstrap": {
		"label": "Bootstrap confidence intervals..."
	},
	"DeltaMethodConfInt": {
		"label": "Delta method confidence interval..."
	},
	"anovaTable": {
		"label": "ANOVA table..."
	},
	"compareModels": {
		"label": "Compare two models..."
	},
	"testLinearHypothesis": {
		"label": "Linear hypothesis..."
	},
	"VIF": {
		"label": "Variance-inflation factors"
	},
	"BreuschPaganTest": {
		"label": "Breusch-Pagan test for heteroscedasticity..."
	},
	"DurbinWatsonTest": {
		"label": "Durbin-Watson test for autocorrelation..."
	},
	"RESETtest": {
		"label": "RESET test for nonlinearity..."
	},
	"OutlierTest": {
		"label": "Bonferroni outlier test"
	},
	"transformResponse": {
		"label": "Response transformation..."
	},
	"plotModel": {
		"label": "Basic diagnostic plots"
	},
	"residualQQPlot": {
		"label": "Residual quantile-comparison plot..."
	},
	"CRPlots": {
		"label": "Component+residual plots..."
	},
	"CRPlot3D": {
		"label": "3D Component+residual plot..."
	},
	"AVPlots": {
		"label": "Added-variable plots..."
	},
	"AVPlot3D": {
		"label": "3D added-variable plot..."
	},
	"InfluencePlot": {
		"label": "Influence plot..."
	},
	"InfluenceIndexPlot": {
		"label": "Influence index plot..."
	},
	"effectPlots": {
		"label": "Effect plots..."
	},
	"predictorEffectPlots": {
		"label": "Predictor effect plots..."
	},
	"setRandomSeed": {
		"label": "Set random number generator seed..."
	},
	"normalQuantiles": {
		"label": "Normal quantiles..."
	},
	"normalProbabilities": {
		"label": "Normal probabilities..."
	},
	"normalDistributionPlot": {
		"label": "Plot normal distribution..."
	},
	"normalDistributionSamples": {
		"label": "Sample from normal distribution..."
	},
	"tQuantiles": {
		"label": "t quantiles..."
	},
	"tProbabilities": {
		"label": "t probabilities..."
	},
	"tDistributionPlot": {
		"label": "Plot t distribution..."
	},
	"tDistributionSamples": {
		"label": "Sample from t distribution..."
	},
	"chisqQuantiles": {
		"label": "Chi-squared quantiles..."
	},
	"chisqProbabilities": {
		"label": "Chi-squared probabilities..."
	},
	"chisqDistributionPlot": {
		"label": "Plot chi-squared distribution..."
	},
	"chisqDistributionSamples": {
		"label": "Sample from chi-squared distribution..."
	},
	"FQuantiles": {
		"label": "F quantiles..."
	},
	"FProbabilities": {
		"label": "F probabilities..."
	},
	"FDistributionPlot": {
		"label": "Plot F distribution..."
	},
	"FDistributionSamples": {
		"label": "Sample from F distribution..."
	},
	"exponentialQuantiles": {
		"label": "Exponential quantiles..."
	},
	"exponentialProbabilities": {
		"label": "Exponential probabilities..."
	},
	"exponentialDistributionPlot": {
		"label": "Plot exponential distribution..."
	},
	"exponentialDistributionSamples": {
		"label": "Sample from exponential distribution..."
	},
	"uniformQuantiles": {
		"label": "Uniform quantiles..."
	},
	"uniformProbabilities": {
		"label": "Uniform probabilities..."
	},
	"uniformDistributionPlot": {
		"label": "Plot uniform distribution..."
	},
	"uniformDistributionSamples": {
		"label": "Sample from uniform distribution..."
	},
	"betaQuantiles": {
		"label": "Beta quantiles..."
	},
	"betaProbabilities": {
		"label": "Beta probabilities..."
	},
	"betaDistributionPlot": {
		"label": "Plot beta distribution..."
	},
	"betaDistributionSamples": {
		"label": "Sample from beta distribution..."
	},
	"CauchyQuantiles": {
		"label": "Cauchy quantiles..."
	},
	"CauchyProbabilities": {
		"label": "Cauchy probabilities..."
	},
	"CauchyDistributionPlot": {
		"label": "Plot Cauchy distribution..."
	},
	"CauchyDistributionSamples": {
		"label": "Sample from Cauchy distribution..."
	},
	"logisticQuantiles": {
		"label": "Logistic quantiles..."
	},
	"logisticProbabilities": {
		"label": "Logistic probabilities..."
	},
	"logisticDistributionPlot": {
		"label": "Plot logistic distribution..."
	},
	"logisticDistributionSamples": {
		"label": "Sample from logistic distribution..."
	},
	"lognormalQuantiles": {
		"label": "Lognormal quantiles..."
	},
	"lognormalProbabilities": {
		"label": "Lognormal probabilities..."
	},
	"lognormalDistributionPlot": {
		"label": "Plot lognormal distribution..."
	},
	"lognormalDistributionSamples": {
		"label": "Sample from lognormal distribution..."
	},
	"gammaQuantiles": {
		"label": "Gamma quantiles..."
	},
	"gammaProbabilities": {
		"label": "Gamma probabilities..."
	},
	"gammaDistributionPlot": {
		"label": "Plot gamma distribution..."
	},
	"gammaDistributionSamples": {
		"label": "Sample from gamma distribution..."
	},
	"WeibullQuantiles": {
		"label": "Weibull quantiles..."
	},
	"WeibullProbabilities": {
		"label": "Weibull probabilities..."
	},
	"WeibullDistributionPlot": {
		"label": "Plot Weibull distribution..."
	},
	"WeibullDistributionSamples": {
		"label": "Sample from Weibull distribution..."
	},
	"GumbelQuantiles": {
		"label": "Gumbel quantiles..."
	},
	"GumbelProbabilities": {
		"label": "Gumbel probabilities..."
	},
	"GumbelDistributionPlot": {
		"label": "Plot Gumbel distribution..."
	},
	"GumbelDistributionSamples": {
		"label": "Sample from Gumbel distribution..."
	},
	"binomialQuantiles": {
		"label": "Binomial quantiles..."
	},
	"binomialProbabilities": {
		"label": "Binomial tail probabilities..."
	},
	"binomialMass": {
		"label": "Binomial probabilities..."
	},
	"binomialDistributionPlot": {
		"label": "Plot binomial distribution..."
	},
	"binomialDistributionSamples": {
		"label": "Sample from binomial distribution..."
	},
	"PoissonQuantiles": {
		"label": "Poisson quantiles..."
	},
	"PoissonProbabilities": {
		"label": "Poisson tail probabilities..."
	},
	"PoissonMass": {
		"label": "Poisson probabilities..."
	},
	"PoissonDistributionPlot": {
		"label": "Plot Poisson distribution..."
	},
	"PoissonDistributionSamples": {
		"label": "Sample from Poisson distribution..."
	},
	"geomQuantiles": {
		"label": "Geometric quantiles..."
	},
	"geomProbabilities": {
		"label": "Geometric tail probabilities..."
	},
	"geomMass": {
		"label": "Geometric probabilities..."
	},
	"geomDistributionPlot": {
		"label": "Plot geometric distribution..."
	},
	"geomDistributionSamples": {
		"label": "Sample from geometric distribution..."
	},
	"hyperQuantiles": {
		"label": "Hypergeometric quantiles..."
	},
	"hyperProbabilities": {
		"label": "Hypergeometric tail probabilities..."
	},
	"hyperMass": {
		"label": "Hypergeometric probabilities..."
	},
	"hyperDistributionPlot": {
		"label": "Plot hypergeometric distribution..."
	},
	"hyperDistributionSamples": {
		"label": "Sample from hypergeometric distribution..."
	},
	"negbinomialQuantiles": {
		"label": "Negative binomial quantiles..."
	},
	"negbinomialProbabilities": {
		"label": "Negative binomial tail probabilities..."
	},
	"negbinomialMass": {
		"label": "Negative binomial probabilities..."
	},
	"negbinomialDistributionPlot": {
		"label": "Plot negative binomial distribution..."
	},
	"negbinomialDistributionSamples": {
		"label": "Sample from negative binomial distribution..."
	},
	"newDataSet2": {
		"label": "New data set..."
	},
	"readDataSet@2": {
		"label": "Import data from text file, clipboard, or URL...",
		"target": "readDataSet"
	},
	"variablesandtypesDataSet": {
		"label": "Variables and types in active data set"
	},
	"ConvertVariables": {
		"label": "Change variables type..."
	},
	"numericToFactor2": {
		"label": "Convert numeric variables to factors..."
	},
	"binVariable2": {
		"label": "Bin numeric variable..."
	},
	"reorderFactors": {
		"label": "Reorder factor levels..."
	},
	"Sindexnumbers": {
		"label": "Simple index numbers..."
	},
	"Cindexnumbers": {
		"label": "Complex index numbers..."
	},
	"BCindexnumbers": {
		"label": "Base change..."
	},
	"Pindexnumbers": {
		"label": "Price index..."
	},
	"Deflation": {
		"label": "Deflation..."
	},
	"resumenVariablesCualitativas": {
		"label": "Frequency distributions for qualitative variables..."
	},
	"resumenNumericoVDiscreta": {
		"label": "Numerical summaries - Discrete variables..."
	},
	"resumenNumericoVContinua": {
		"label": "Numerical summaries..."
	},
	"resumenNumericoPonderada": {
		"label": "Numerical summaries - Weighted variables..."
	},
	"resumenDatosTabulados": {
		"label": "Numerical summaries - Tabulated data..."
	},
	"genericDistrDefine": {
		"label": "Continuous Generic distribution definition..."
	},
	"genericDistrQuantiles": {
		"label": "Continuous Generic quantiles..."
	},
	"genericProbabilitiesInter": {
		"label": "Continuous Generic probabilities..."
	},
	"genericDistrPlot": {
		"label": "Plot continuous Generic distribution..."
	},
	"genericDistrCharac": {
		"label": "Continuous Generic characteristics..."
	},
	"genericDistrSamples": {
		"label": "Sample from Continuous Generic distribution..."
	},
	"normalDistrQuantiles": {
		"label": "Normal quantiles..."
	},
	"normalProbabilitiesInter": {
		"label": "Normal probabilities..."
	},
	"normalDistrPlot": {
		"label": "Plot normal distribution..."
	},
	"normalDistrCharac": {
		"label": "Normal characteristics..."
	},
	"normalDistrSamples": {
		"label": "Sample from normal distribution..."
	},
	"tDistrQuantiles": {
		"label": "t quantiles..."
	},
	"tProbabilitiesInter": {
		"label": "t probabilities..."
	},
	"tDistrPlot": {
		"label": "Plot t distribution..."
	},
	"tDistrCharac": {
		"label": "t characteristics..."
	},
	"tDistrSamples": {
		"label": "Sample from t distribution..."
	},
	"chisqDistrQuantiles": {
		"label": "Chi-squared quantiles..."
	},
	"chisqProbabilitiesInter": {
		"label": "Chi-squared probabilities..."
	},
	"chisqDistrPlot": {
		"label": "Plot chi-squared distribution..."
	},
	"chisqDistrCharac": {
		"label": "ChiSquared characteristics..."
	},
	"chisqDistrSamples": {
		"label": "Sample from chi-squared distribution..."
	},
	"FDistrQuantiles": {
		"label": "F quantiles..."
	},
	"FProbabilitiesInter": {
		"label": "F probabilities..."
	},
	"FDistrPlot": {
		"label": "Plot F distribution..."
	},
	"FDistrCharac": {
		"label": "F characteristics..."
	},
	"FDistrSamples": {
		"label": "Sample from F distribution..."
	},
	"exponentialDistrQuantiles": {
		"label": "Exponential quantiles..."
	},
	"exponentialProbabilitiesInter": {
		"label": "Exponential probabilities..."
	},
	"exponentialDistrPlot": {
		"label": "Plot exponential distribution..."
	},
	"exponentialDistrCharac": {
		"label": "Exponential characteristics..."
	},
	"exponentialDistrSamples": {
		"label": "Sample from exponential distribution..."
	},
	"uniformDistrQuantiles": {
		"label": "Uniform quantiles..."
	},
	"uniformProbabilitiesInter": {
		"label": "Uniform probabilities..."
	},
	"uniformDistrPlot": {
		"label": "Plot uniform distribution..."
	},
	"uniformDistrCharac": {
		"label": "Uniform characteristics..."
	},
	"uniformDistrSamples": {
		"label": "Sample from uniform distribution..."
	},
	"DgenericDistrDefine": {
		"label": "Discrete Generic distribution definition..."
	},
	"DgenericDistrQuantiles": {
		"label": "Discrete Generic quantiles..."
	},
	"DgenericProbabilitiesInter": {
		"label": "Discrete Generic tail probabilities..."
	},
	"DgenericDistrMass": {
		"label": "Discrete Generic probabilities..."
	},
	"DgenericDistrPlot": {
		"label": "Plot discrete Generic distribution..."
	},
	"DgenericDistrCharac": {
		"label": "Discrete Generic characteristics..."
	},
	"DgenericDistrSamples": {
		"label": "Sample from Discrete Generic distribution..."
	},
	"binomialDistrQuantiles": {
		"label": "Binomial quantiles..."
	},
	"binomialProbabilitiesInter": {
		"label": "Binomial tail probabilities..."
	},
	"binomialDistrMass": {
		"label": "Binomial probabilities..."
	},
	"binomialDistrPlot": {
		"label": "Plot binomial distribution..."
	},
	"binomialDistrCharac": {
		"label": "Binomial characteristics..."
	},
	"binomialDistrSamples": {
		"label": "Sample from binomial distribution..."
	},
	"PoissonDistrQuantiles": {
		"label": "Poisson quantiles..."
	},
	"PoissonProbabilitiesInter": {
		"label": "Poisson tail probabilities..."
	},
	"PoissonDistrMass": {
		"label": "Poisson probabilities..."
	},
	"PoissonDistrPlot": {
		"label": "Plot Poisson distribution..."
	},
	"PoissonDistrCharac": {
		"label": "Poisson characteristics..."
	},
	"PoissonDistrSamples": {
		"label": "Sample from Poisson distribution..."
	},
	"geomDistrQuantiles": {
		"label": "Geometric quantiles..."
	},
	"geomProbabilitiesInter": {
		"label": "Geometric tail probabilities..."
	},
	"geomDistrMass": {
		"label": "Geometric probabilities..."
	},
	"geomDistrPlot": {
		"label": "Plot geometric distribution..."
	},
	"geomDistrCharac": {
		"label": "Geometric characteristics..."
	},
	"geomDistrSamples": {
		"label": "Sample from geometric distribution..."
	},
	"negbinomialDistrQuantiles": {
		"label": "Negative binomial quantiles..."
	},
	"negbinomialProbabilitiesInter": {
		"label": "Negative binomial tail probabilities..."
	},
	"negbinomialDistrMass": {
		"label": "Negative binomial probabilities..."
	},
	"negbinomialDistrPlot": {
		"label": "Plot negative binomial distribution..."
	},
	"negbinomialDistrCharac": {
		"label": "NegativeBinomial characteristics..."
	},
	"negbinomialDistrSamples": {
		"label": "Sample from negative binomial distribution..."
	},
	"intervaloConfianzaMedia": {
		"label": "Confidence interval for the mean..."
	},
	"intervaloConfianzaVarianza": {
		"label": "Confidence interval for the variance..."
	},
	"intervaloConfianzaProporcion": {
		"label": "Confidence interval for a proportion..."
	},
	"intervaloConfianzaMediasIndependientes": {
		"label": "Confidence interval for the difference of independent means..."
	},
	"intervaloConfianzaMediasPareadas": {
		"label": "Confidence interval for mean paired difference..."
	},
	"intervaloConfianza2Varianzas": {
		"label": "Confidence interval for the ratio of two variances..."
	},
	"intervaloConfianzaDiferenciaProporciones": {
		"label": "Confidence interval for difference of proportions..."
	},
	"contrasteHipotesisMedia": {
		"label": "Hypothesis testing for the mean..."
	},
	"contrasteHipotesisVarianza": {
		"label": "Hypothesis testing for the variance..."
	},
	"contrastHipotesisProporcion": {
		"label": "Hypothesis testing for a proportion..."
	},
	"contrasteHipotesisMediasIndependientes": {
		"label": "Hypothesis testing for independent means..."
	},
	"contrasteHipotesisMediasPareadas": {
		"label": "Hypothesis testing for paired means..."
	},
	"contrasteHipotesis2Varianzas": {
		"label": "Hypothesis testing for the ratio of two variances..."
	},
	"contrasteHipotesisDiferenciaProporciones": {
		"label": "Hypothesis testing for difference of proportions..."
	},
	"loadPackages": {
		"label": "Load package(s)..."
	},
	"loadPlugins": {
		"label": "Load Rcmdr plug-in(s)..."
	},
	"Options": {
		"label": "Options..."
	},
	"installPackages": {
		"label": "Install package(s)..."
	},
	"updatePackages": {
		"label": "Update packages..."
	},
	"installLocalPackages": {
		"label": "Install package(s) from local files..."
	},
	"setCranMirror": {
		"label": "Set CRAN mirror..."
	},
	"listInstalledPackages": {
		"label": "Installed packages..."
	},
	"interruptR": {
		"label": "Interrupt R"
	},
	"helpCommander": {
		"label": "Commander help"
	},
	"browseManual": {
		"label": "Introduction to the R Commander"
	},
	"browseEnglishManual": {
		"label": "Introduction to the R Commander (English version)"
	},
	"browseRcmdrWebsite": {
		"label": "R Commander website"
	},
	"helpAboutCommander": {
		"label": "About Rcmdr"
	},
	"browseRcmdrHexSticker": {
		"label": "R Commander hex sticker"
	},
	"startHelp": {
		"label": "Start R help system"
	},
	"browseRWebsite": {
		"label": "R website"
	},
	"browseRMarkdown": {
		"label": "Using R Markdown"
	}
}; };
  __modules["vendor/rcmdr/data/functions.json"] = function(_req, module) { module.exports = {
	"AbscontDistribution": [
		"genericDistrDefine"
	],
	"addmargins": [
		"twoWayTableFromCounts"
	],
	"aggregate": [
		"Aggregate"
	],
	"AIC": [
		"aic"
	],
	"allEffects": [
		"effectPlots"
	],
	"anova": [
		"compareModels"
	],
	"Anova": [
		"multiWayAnova",
		"oneWayRepeatedMeasures",
		"twoWayRepeatedMeasures",
		"anovaTable"
	],
	"aov": [
		"oneWayAnova"
	],
	"aovreml": [
		"oneWayAnovaRE"
	],
	"aovremm": [
		"oneWayAnovaRE"
	],
	"apply": [
		"FriedmanTest",
		"normalDistributionSamples",
		"tDistributionSamples",
		"chisqDistributionSamples",
		"FDistributionSamples",
		"exponentialDistributionSamples",
		"uniformDistributionSamples",
		"betaDistributionSamples",
		"CauchyDistributionSamples",
		"logisticDistributionSamples",
		"lognormalDistributionSamples",
		"gammaDistributionSamples",
		"WeibullDistributionSamples",
		"GumbelDistributionSamples",
		"binomialDistributionSamples",
		"PoissonDistributionSamples",
		"geomDistributionSamples",
		"hyperDistributionSamples",
		"negbinomialDistributionSamples",
		"genericDistrSamples",
		"normalDistrSamples",
		"tDistrSamples",
		"chisqDistrSamples",
		"FDistrSamples",
		"exponentialDistrSamples",
		"uniformDistrSamples",
		"DgenericDistrSamples",
		"binomialDistrSamples",
		"PoissonDistrSamples",
		"geomDistrSamples",
		"negbinomialDistrSamples"
	],
	"as.data.frame": [
		"importMinitab",
		"CFA",
		"normalDistributionSamples",
		"tDistributionSamples",
		"chisqDistributionSamples",
		"FDistributionSamples",
		"exponentialDistributionSamples",
		"uniformDistributionSamples",
		"betaDistributionSamples",
		"CauchyDistributionSamples",
		"logisticDistributionSamples",
		"lognormalDistributionSamples",
		"gammaDistributionSamples",
		"WeibullDistributionSamples",
		"GumbelDistributionSamples",
		"binomialDistributionSamples",
		"PoissonDistributionSamples",
		"geomDistributionSamples",
		"hyperDistributionSamples",
		"negbinomialDistributionSamples",
		"genericDistrSamples",
		"normalDistrSamples",
		"tDistrSamples",
		"chisqDistrSamples",
		"FDistrSamples",
		"exponentialDistrSamples",
		"uniformDistrSamples",
		"DgenericDistrSamples",
		"binomialDistrSamples",
		"PoissonDistrSamples",
		"geomDistrSamples",
		"negbinomialDistrSamples",
		"listInstalledPackages"
	],
	"as.factor": [
		"numericToFactor",
		"hclustSummary",
		"ConvertVariables"
	],
	"as.matrix": [
		"Sindexnumbers",
		"BCindexnumbers",
		"Deflation"
	],
	"as.ordered": [
		"numericToFactor2",
		"binVariable2"
	],
	"as.vector": [
		"intervaloConfianzaMedia",
		"intervaloConfianzaVarianza",
		"intervaloConfianzaProporcion",
		"intervaloConfianzaMediasIndependientes",
		"intervaloConfianzaMediasPareadas",
		"intervaloConfianza2Varianzas",
		"intervaloConfianzaDiferenciaProporciones"
	],
	"assignCluster": [
		"kmeansClustering",
		"appendHclustGroup"
	],
	"avPlot3d": [
		"AVPlot3D"
	],
	"avPlots": [
		"AVPlots"
	],
	"barplot": [
		"barGraph"
	],
	"Barplot": [
		"barGraph"
	],
	"bartlett.test": [
		"BartlettTest"
	],
	"BIC": [
		"bic"
	],
	"Binom": [
		"binomialDistrQuantiles",
		"binomialProbabilitiesInter",
		"binomialDistrMass",
		"binomialDistrPlot",
		"binomialDistrCharac",
		"binomialDistrSamples"
	],
	"binom.test": [
		"singleProportionTest"
	],
	"binVariable": [
		"binVariable",
		"binVariable2"
	],
	"biplot": [
		"kmeansClustering",
		"hclustSummary"
	],
	"Boot": [
		"Bootstrap"
	],
	"Boxplot": [
		"boxPlot"
	],
	"bptest": [
		"BreuschPaganTest"
	],
	"browseURL": [
		"browseRcmdrHexSticker"
	],
	"by": [
		"hclustSummary"
	],
	"calcular_frecuencia": [
		"resumenVariablesCualitativas"
	],
	"calcularResumenDatosTabulados": [
		"resumenDatosTabulados"
	],
	"calcularResumenVariablesContinuas": [
		"resumenNumericoVContinua"
	],
	"calcularResumenVariablesDiscretas": [
		"resumenNumericoVDiscreta"
	],
	"cfa": [
		"CFA"
	],
	"characRV": [
		"genericDistrCharac",
		"normalDistrCharac",
		"tDistrCharac",
		"chisqDistrCharac",
		"FDistrCharac",
		"exponentialDistrCharac",
		"uniformDistrCharac",
		"DgenericDistrCharac",
		"binomialDistrCharac",
		"PoissonDistrCharac",
		"geomDistrCharac",
		"negbinomialDistrCharac"
	],
	"Chisq": [
		"chisqDistrQuantiles",
		"chisqProbabilitiesInter",
		"chisqDistrPlot",
		"chisqDistrCharac",
		"chisqDistrSamples"
	],
	"chisq.test": [
		"twoWayTable",
		"twoWayTableFromCounts",
		"enterTable"
	],
	"colorRamp": [
		"genericProbabilitiesInter",
		"normalProbabilitiesInter",
		"tProbabilitiesInter",
		"chisqProbabilitiesInter",
		"FProbabilitiesInter",
		"exponentialProbabilitiesInter",
		"uniformProbabilitiesInter",
		"DgenericProbabilitiesInter",
		"binomialProbabilitiesInter",
		"PoissonProbabilitiesInter",
		"geomProbabilitiesInter",
		"negbinomialProbabilitiesInter"
	],
	"colorRampPalette": [
		"genericProbabilitiesInter",
		"normalProbabilitiesInter",
		"tProbabilitiesInter",
		"chisqProbabilitiesInter",
		"FProbabilitiesInter",
		"exponentialProbabilitiesInter",
		"uniformProbabilitiesInter",
		"DgenericProbabilitiesInter",
		"binomialProbabilitiesInter",
		"PoissonProbabilitiesInter",
		"geomProbabilitiesInter",
		"negbinomialProbabilitiesInter"
	],
	"compareCoefs": [
		"compareCoefficients"
	],
	"ComplexIN": [
		"Cindexnumbers"
	],
	"confint": [
		"Bootstrap"
	],
	"Confint": [
		"confidenceIntervals"
	],
	"contrasts": [
		"setContrasts"
	],
	"cooks.distance": [
		"addObservationStatistics"
	],
	"cor": [
		"correlationMatrix",
		"correlationTest"
	],
	"cor.test": [
		"correlationTest"
	],
	"cov": [
		"Reliability"
	],
	"Cprop.test": [
		"intervaloConfianzaProporcion",
		"intervaloConfianzaDiferenciaProporciones",
		"contrastHipotesisProporcion",
		"contrasteHipotesisDiferenciaProporciones"
	],
	"crPlot3d": [
		"CRPlot3D"
	],
	"crPlots": [
		"CRPlots"
	],
	"cumsum": [
		"DgenericDistrMass",
		"binomialDistrMass",
		"PoissonDistrMass",
		"geomDistrMass",
		"negbinomialDistrMass"
	],
	"cutree": [
		"hclustSummary",
		"appendHclustGroup"
	],
	"d": [
		"DgenericDistrMass",
		"binomialDistrMass",
		"PoissonDistrMass",
		"geomDistrMass",
		"negbinomialDistrMass"
	],
	"D": [
		"genericDistrDefine"
	],
	"data": [
		"listDataSetsInPackages",
		"readDataFromPackage"
	],
	"dbeta": [
		"betaDistributionPlot"
	],
	"dbinom": [
		"binomialMass",
		"binomialDistributionPlot"
	],
	"dcauchy": [
		"CauchyDistributionPlot"
	],
	"dchisq": [
		"chisqDistributionPlot"
	],
	"Deflat": [
		"Deflation"
	],
	"DeltaMethod": [
		"DeltaMethodConfInt"
	],
	"density": [
		"DensityPlot"
	],
	"densityPlot": [
		"DensityPlot"
	],
	"dev.copy": [
		"saveBitmap",
		"savePDF"
	],
	"dev.off": [
		"saveBitmap",
		"savePDF"
	],
	"dexp": [
		"exponentialDistributionPlot"
	],
	"df": [
		"FDistributionPlot"
	],
	"dgamma": [
		"gammaDistributionPlot"
	],
	"dgeom": [
		"geomMass",
		"geomDistributionPlot"
	],
	"dgumbel": [
		"GumbelDistributionPlot"
	],
	"dhyper": [
		"hyperMass",
		"hyperDistributionPlot"
	],
	"dimnames": [
		"enterTable"
	],
	"dir.create": [
		"installPackages",
		"updatePackages"
	],
	"DiscreteDistribution": [
		"DgenericDistrDefine"
	],
	"discretePlot": [
		"DiscretePlot"
	],
	"dist": [
		"hierarchicalCluster"
	],
	"dlnorm": [
		"lognormalDistributionPlot"
	],
	"dlogis": [
		"logisticDistributionPlot"
	],
	"dnbinom": [
		"negbinomialMass",
		"negbinomialDistributionPlot"
	],
	"dnorm": [
		"normalDistributionPlot"
	],
	"Dotplot": [
		"DotPlot"
	],
	"dpois": [
		"PoissonMass",
		"PoissonDistributionPlot"
	],
	"drop": [
		"Sindexnumbers",
		"BCindexnumbers",
		"Deflation"
	],
	"droplevels": [
		"dropUnusedFactorLevels"
	],
	"dt": [
		"tDistributionPlot"
	],
	"dunif": [
		"uniformDistributionPlot"
	],
	"dweibull": [
		"WeibullDistributionPlot"
	],
	"dwtest": [
		"DurbinWatsonTest"
	],
	"edit": [
		"editDataSet"
	],
	"Effect": [
		"effectPlots"
	],
	"eval": [
		"genericDistrDefine"
	],
	"Exp": [
		"exponentialDistrQuantiles",
		"exponentialProbabilitiesInter",
		"exponentialDistrPlot",
		"exponentialDistrCharac",
		"exponentialDistrSamples"
	],
	"expression": [
		"genericDistrDefine"
	],
	"factanal": [
		"factorAnalysis"
	],
	"Fd": [
		"FDistrQuantiles",
		"FProbabilitiesInter",
		"FDistrPlot",
		"FDistrCharac",
		"FDistrSamples"
	],
	"file.exists": [
		"installPackages",
		"updatePackages"
	],
	"file.path": [
		"installPackages",
		"updatePackages"
	],
	"fisher.test": [
		"twoWayTable",
		"twoWayTableFromCounts",
		"enterTable"
	],
	"fitted": [
		"addObservationStatistics"
	],
	"fitted.values": [
		"BreuschPaganTest"
	],
	"format.pval": [
		"contrasteHipotesisMedia",
		"contrasteHipotesisVarianza",
		"contrastHipotesisProporcion",
		"contrasteHipotesisMediasIndependientes",
		"contrasteHipotesisMediasPareadas",
		"contrasteHipotesis2Varianzas",
		"contrasteHipotesisDiferenciaProporciones"
	],
	"friedman.test": [
		"FriedmanTest"
	],
	"Geom": [
		"geomDistrQuantiles",
		"geomProbabilitiesInter",
		"geomDistrMass",
		"geomDistrPlot",
		"geomDistrCharac",
		"geomDistrSamples"
	],
	"getOption": [
		"installPackages",
		"updatePackages",
		"setCranMirror"
	],
	"glm": [
		"generalizedLinearModel"
	],
	"glmer": [
		"generalizedLinearMixedModel"
	],
	"grepl": [
		"installPackages",
		"updatePackages"
	],
	"gsub": [
		"binVariable2"
	],
	"hatvalues": [
		"addObservationStatistics"
	],
	"hclust": [
		"hierarchicalCluster"
	],
	"help": [
		"helpDataSet",
		"helpCommander"
	],
	"help.start": [
		"startHelp"
	],
	"hist": [
		"Histogram"
	],
	"Hist": [
		"Histogram"
	],
	"indexplot": [
		"indexPlot"
	],
	"influenceIndexPlot": [
		"InfluenceIndexPlot"
	],
	"influencePlot": [
		"InfluencePlot"
	],
	"install.packages": [
		"installPackages",
		"updatePackages",
		"installLocalPackages"
	],
	"installed.packages": [
		"listInstalledPackages"
	],
	"interaction": [
		"BartlettTest"
	],
	"IQR": [
		"numericalSummaries"
	],
	"is.factor": [
		"binVariable2"
	],
	"is.null": [
		"installPackages",
		"updatePackages"
	],
	"KMeans": [
		"kmeansClustering"
	],
	"kruskal.test": [
		"KruskalWallisTest"
	],
	"leveneTest": [
		"LeveneTest"
	],
	"library": [
		"CFA",
		"multinomialLogitModel",
		"ordinalRegressionModel",
		"linearMixedModel",
		"generalizedLinearMixedModel",
		"stemAndLeaf",
		"Xyplot",
		"Scatter3D",
		"saveRglGraph",
		"subsetRegression",
		"BreuschPaganTest",
		"DurbinWatsonTest",
		"RESETtest",
		"CRPlot3D",
		"AVPlot3D",
		"genericDistrDefine",
		"genericDistrQuantiles",
		"genericProbabilitiesInter",
		"genericDistrPlot",
		"genericDistrCharac",
		"genericDistrSamples",
		"normalDistrQuantiles",
		"normalProbabilitiesInter",
		"normalDistrPlot",
		"normalDistrCharac",
		"normalDistrSamples",
		"tDistrQuantiles",
		"tProbabilitiesInter",
		"tDistrPlot",
		"tDistrCharac",
		"tDistrSamples",
		"chisqDistrQuantiles",
		"chisqProbabilitiesInter",
		"chisqDistrPlot",
		"chisqDistrCharac",
		"chisqDistrSamples",
		"FDistrQuantiles",
		"FProbabilitiesInter",
		"FDistrPlot",
		"FDistrCharac",
		"FDistrSamples",
		"exponentialDistrQuantiles",
		"exponentialProbabilitiesInter",
		"exponentialDistrPlot",
		"exponentialDistrCharac",
		"exponentialDistrSamples",
		"uniformDistrQuantiles",
		"uniformProbabilitiesInter",
		"uniformDistrPlot",
		"uniformDistrCharac",
		"uniformDistrSamples",
		"DgenericDistrDefine",
		"DgenericDistrQuantiles",
		"DgenericProbabilitiesInter",
		"DgenericDistrMass",
		"DgenericDistrPlot",
		"DgenericDistrCharac",
		"DgenericDistrSamples",
		"binomialDistrQuantiles",
		"binomialProbabilitiesInter",
		"binomialDistrMass",
		"binomialDistrPlot",
		"binomialDistrCharac",
		"binomialDistrSamples",
		"PoissonDistrQuantiles",
		"PoissonProbabilitiesInter",
		"PoissonDistrMass",
		"PoissonDistrPlot",
		"PoissonDistrCharac",
		"PoissonDistrSamples",
		"geomDistrQuantiles",
		"geomProbabilitiesInter",
		"geomDistrMass",
		"geomDistrPlot",
		"geomDistrCharac",
		"geomDistrSamples",
		"negbinomialDistrQuantiles",
		"negbinomialProbabilitiesInter",
		"negbinomialDistrMass",
		"negbinomialDistrPlot",
		"negbinomialDistrCharac",
		"negbinomialDistrSamples",
		"loadPackages",
		"loadPlugins"
	],
	"lineplot": [
		"linePlot"
	],
	"listTypesVariables": [
		"variablesandtypesDataSet"
	],
	"lm": [
		"multiWayAnova",
		"oneWayRepeatedMeasures",
		"twoWayRepeatedMeasures",
		"linearRegressionModel",
		"linearModel"
	],
	"lmer": [
		"linearMixedModel"
	],
	"load": [
		"loadDataSet"
	],
	"loadings": [
		"principalComponents"
	],
	"mean": [
		"onesampleWilcoxonTest",
		"numericalSummaries",
		"statisticsTable"
	],
	"median": [
		"onesampleWilcoxonTest",
		"pairedWilcoxonTest",
		"randomnessNTest",
		"numericalSummaries",
		"statisticsTable"
	],
	"merge": [
		"mergeDataSets"
	],
	"mergeRows": [
		"mergeDataSets"
	],
	"message": [
		"installPackages"
	],
	"model.matrix": [
		"kmeansClustering",
		"hierarchicalCluster"
	],
	"multinom": [
		"multinomialLogitModel"
	],
	"na.omit": [
		"filterNA",
		"FriedmanTest"
	],
	"Nbinom": [
		"negbinomialDistrQuantiles",
		"negbinomialProbabilitiesInter",
		"negbinomialDistrMass",
		"negbinomialDistrPlot",
		"negbinomialDistrCharac",
		"negbinomialDistrSamples"
	],
	"Norm": [
		"normalDistrQuantiles",
		"normalProbabilitiesInter",
		"normalDistrPlot",
		"normalDistrCharac",
		"normalDistrSamples"
	],
	"normalityTest": [
		"NormalityTest"
	],
	"nrow": [
		"addObsNumbers",
		"addObservationStatistics"
	],
	"numeric.runs.test": [
		"randomnessNTest"
	],
	"numSummary": [
		"numericalSummaries",
		"oneWayAnova",
		"oneWayAnovaRE"
	],
	"nzchar": [
		"installPackages"
	],
	"options": [
		"installPackages",
		"updatePackages",
		"setCranMirror"
	],
	"outlierTest": [
		"OutlierTest"
	],
	"p": [
		"genericProbabilitiesInter",
		"normalProbabilitiesInter",
		"tProbabilitiesInter",
		"chisqProbabilitiesInter",
		"FProbabilitiesInter",
		"exponentialProbabilitiesInter",
		"uniformProbabilitiesInter",
		"DgenericProbabilitiesInter",
		"binomialProbabilitiesInter",
		"PoissonProbabilitiesInter",
		"geomProbabilitiesInter",
		"negbinomialProbabilitiesInter"
	],
	"packageDescription": [
		"helpAboutCommander"
	],
	"palette": [
		"setPalette",
		"barGraph",
		"pieChart"
	],
	"partial.cor": [
		"correlationMatrix"
	],
	"path.expand": [
		"installPackages",
		"updatePackages"
	],
	"pbeta": [
		"betaProbabilities",
		"betaDistributionPlot"
	],
	"pbinom": [
		"binomialProbabilities",
		"binomialDistributionPlot"
	],
	"pcauchy": [
		"CauchyProbabilities",
		"CauchyDistributionPlot"
	],
	"pchisq": [
		"chisqProbabilities",
		"chisqDistributionPlot"
	],
	"pexp": [
		"exponentialProbabilities",
		"exponentialDistributionPlot"
	],
	"pf": [
		"FProbabilities",
		"FDistributionPlot"
	],
	"pgamma": [
		"gammaProbabilities",
		"gammaDistributionPlot"
	],
	"pgeom": [
		"geomProbabilities",
		"geomDistributionPlot"
	],
	"pgumbel": [
		"GumbelProbabilities",
		"GumbelDistributionPlot"
	],
	"phyper": [
		"hyperProbabilities",
		"hyperDistributionPlot"
	],
	"piechart": [
		"pieChart"
	],
	"plnorm": [
		"lognormalProbabilities",
		"lognormalDistributionPlot"
	],
	"plogis": [
		"logisticProbabilities",
		"logisticDistributionPlot"
	],
	"plotBoot": [
		"Bootstrap"
	],
	"plotDistr": [
		"normalDistributionPlot",
		"tDistributionPlot",
		"chisqDistributionPlot",
		"FDistributionPlot",
		"exponentialDistributionPlot",
		"uniformDistributionPlot",
		"betaDistributionPlot",
		"CauchyDistributionPlot",
		"logisticDistributionPlot",
		"lognormalDistributionPlot",
		"gammaDistributionPlot",
		"WeibullDistributionPlot",
		"GumbelDistributionPlot",
		"binomialDistributionPlot",
		"PoissonDistributionPlot",
		"geomDistributionPlot",
		"hyperDistributionPlot",
		"negbinomialDistributionPlot"
	],
	"plotMeans": [
		"PlotMeans"
	],
	"plotRegions": [
		"genericProbabilitiesInter",
		"genericDistrPlot",
		"normalProbabilitiesInter",
		"normalDistrPlot",
		"tProbabilitiesInter",
		"tDistrPlot",
		"chisqProbabilitiesInter",
		"chisqDistrPlot",
		"FProbabilitiesInter",
		"FDistrPlot",
		"exponentialProbabilitiesInter",
		"exponentialDistrPlot",
		"uniformProbabilitiesInter",
		"uniformDistrPlot",
		"DgenericProbabilitiesInter",
		"DgenericDistrPlot",
		"binomialProbabilitiesInter",
		"binomialDistrPlot",
		"PoissonProbabilitiesInter",
		"PoissonDistrPlot",
		"geomProbabilitiesInter",
		"geomDistrPlot",
		"negbinomialProbabilitiesInter",
		"negbinomialDistrPlot"
	],
	"pnbinom": [
		"negbinomialProbabilities",
		"negbinomialDistributionPlot"
	],
	"pnorm": [
		"normalProbabilities",
		"normalDistributionPlot"
	],
	"Pois": [
		"PoissonDistrQuantiles",
		"PoissonProbabilitiesInter",
		"PoissonDistrMass",
		"PoissonDistrPlot",
		"PoissonDistrCharac",
		"PoissonDistrSamples"
	],
	"polr": [
		"ordinalRegressionModel"
	],
	"powerTransform": [
		"transformVariables",
		"transformResponse"
	],
	"ppois": [
		"PoissonProbabilities",
		"PoissonDistributionPlot"
	],
	"predictorEffects": [
		"predictorEffectPlots"
	],
	"princomp": [
		"principalComponents",
		"kmeansClustering",
		"hclustSummary"
	],
	"prop.test": [
		"singleProportionTest",
		"twoSampleProportionsTest"
	],
	"pt": [
		"tProbabilities",
		"tDistributionPlot"
	],
	"punif": [
		"uniformProbabilities",
		"uniformDistributionPlot"
	],
	"pweibull": [
		"WeibullProbabilities",
		"WeibullDistributionPlot"
	],
	"q": [
		"genericDistrQuantiles",
		"genericDistrPlot",
		"normalDistrQuantiles",
		"normalDistrPlot",
		"tDistrQuantiles",
		"tDistrPlot",
		"chisqDistrQuantiles",
		"chisqDistrPlot",
		"FDistrQuantiles",
		"FDistrPlot",
		"exponentialDistrQuantiles",
		"exponentialDistrPlot",
		"uniformDistrQuantiles",
		"uniformDistrPlot",
		"DgenericDistrQuantiles",
		"DgenericDistrPlot",
		"binomialDistrQuantiles",
		"binomialDistrPlot",
		"PoissonDistrQuantiles",
		"PoissonDistrPlot",
		"geomDistrQuantiles",
		"geomDistrPlot",
		"negbinomialDistrQuantiles",
		"negbinomialDistrPlot"
	],
	"qbeta": [
		"betaQuantiles"
	],
	"qbinom": [
		"binomialQuantiles"
	],
	"qcauchy": [
		"CauchyQuantiles"
	],
	"qchisq": [
		"chisqQuantiles"
	],
	"qexp": [
		"exponentialQuantiles"
	],
	"qf": [
		"FQuantiles"
	],
	"qgamma": [
		"gammaQuantiles"
	],
	"qgeom": [
		"geomQuantiles"
	],
	"qgumbel": [
		"GumbelQuantiles"
	],
	"qhyper": [
		"hyperQuantiles"
	],
	"qlnorm": [
		"lognormalQuantiles"
	],
	"qlogis": [
		"logisticQuantiles"
	],
	"qnbinom": [
		"negbinomialQuantiles"
	],
	"qnorm": [
		"normalQuantiles"
	],
	"qpois": [
		"PoissonQuantiles"
	],
	"qqline": [
		"QQPlot"
	],
	"qqnorm": [
		"QQPlot"
	],
	"qqPlot": [
		"QQPlot",
		"residualQQPlot"
	],
	"qt": [
		"tQuantiles"
	],
	"quantile": [
		"numericalSummaries"
	],
	"quasipoisson": [
		"generalizedLinearModel",
		"generalizedLinearMixedModel"
	],
	"quit": [
		"closeCommanderAndR"
	],
	"qunif": [
		"uniformQuantiles"
	],
	"qweibull": [
		"WeibullQuantiles"
	],
	"r": [
		"genericDistrSamples",
		"normalDistrSamples",
		"tDistrSamples",
		"chisqDistrSamples",
		"FDistrSamples",
		"exponentialDistrSamples",
		"uniformDistrSamples",
		"DgenericDistrSamples",
		"binomialDistrSamples",
		"PoissonDistrSamples",
		"geomDistrSamples",
		"negbinomialDistrSamples"
	],
	"rainbow_hcl": [
		"pieChart"
	],
	"rbeta": [
		"betaDistributionSamples"
	],
	"rbinom": [
		"binomialDistributionSamples"
	],
	"rcauchy": [
		"CauchyDistributionSamples"
	],
	"rchisq": [
		"chisqDistributionSamples"
	],
	"read.mtp": [
		"importMinitab"
	],
	"read.table": [
		"readDataSet",
		"binVariable2"
	],
	"readSAS": [
		"importSASb7dat"
	],
	"readSPSS": [
		"importSPSS"
	],
	"readStata": [
		"importSTATA"
	],
	"readXL": [
		"importExcel"
	],
	"Recode": [
		"RecodeDialog"
	],
	"regsubsets": [
		"subsetRegression"
	],
	"reliability": [
		"Reliability"
	],
	"remove": [
		"enterTable",
		"kmeansClustering",
		"Bootstrap"
	],
	"repeatedMeasuresPlot": [
		"oneWayRepeatedMeasures",
		"twoWayRepeatedMeasures"
	],
	"resettest": [
		"RESETtest"
	],
	"reshapeL2W": [
		"reshapeLong2Wide"
	],
	"reshapeW2L": [
		"reshapeWide2Long"
	],
	"residuals": [
		"addObservationStatistics"
	],
	"rexp": [
		"exponentialDistributionSamples"
	],
	"rf": [
		"FDistributionSamples"
	],
	"rgamma": [
		"gammaDistributionSamples"
	],
	"rgb": [
		"genericProbabilitiesInter",
		"normalProbabilitiesInter",
		"tProbabilitiesInter",
		"chisqProbabilitiesInter",
		"FProbabilitiesInter",
		"exponentialProbabilitiesInter",
		"uniformProbabilitiesInter",
		"DgenericProbabilitiesInter",
		"binomialProbabilitiesInter",
		"PoissonProbabilitiesInter",
		"geomProbabilitiesInter",
		"negbinomialProbabilitiesInter"
	],
	"rgeom": [
		"geomDistributionSamples"
	],
	"rgl.snapshot": [
		"saveRglGraph"
	],
	"rgumbel": [
		"GumbelDistributionSamples"
	],
	"rhyper": [
		"hyperDistributionSamples"
	],
	"rlnorm": [
		"lognormalDistributionSamples"
	],
	"rlogis": [
		"logisticDistributionSamples"
	],
	"rnbinom": [
		"negbinomialDistributionSamples"
	],
	"rnorm": [
		"normalDistributionSamples"
	],
	"row.names": [
		"setCaseNames"
	],
	"rowMeans": [
		"normalDistributionSamples",
		"tDistributionSamples",
		"chisqDistributionSamples",
		"FDistributionSamples",
		"exponentialDistributionSamples",
		"uniformDistributionSamples",
		"betaDistributionSamples",
		"CauchyDistributionSamples",
		"logisticDistributionSamples",
		"lognormalDistributionSamples",
		"gammaDistributionSamples",
		"WeibullDistributionSamples",
		"GumbelDistributionSamples",
		"binomialDistributionSamples",
		"PoissonDistributionSamples",
		"geomDistributionSamples",
		"hyperDistributionSamples",
		"negbinomialDistributionSamples",
		"genericDistrSamples",
		"normalDistrSamples",
		"tDistrSamples",
		"chisqDistrSamples",
		"FDistrSamples",
		"exponentialDistrSamples",
		"uniformDistrSamples",
		"DgenericDistrSamples",
		"binomialDistrSamples",
		"PoissonDistrSamples",
		"geomDistrSamples",
		"negbinomialDistrSamples"
	],
	"rowPercents": [
		"twoSampleProportionsTest"
	],
	"rowSums": [
		"normalDistributionSamples",
		"tDistributionSamples",
		"chisqDistributionSamples",
		"FDistributionSamples",
		"exponentialDistributionSamples",
		"uniformDistributionSamples",
		"betaDistributionSamples",
		"CauchyDistributionSamples",
		"logisticDistributionSamples",
		"lognormalDistributionSamples",
		"gammaDistributionSamples",
		"WeibullDistributionSamples",
		"GumbelDistributionSamples",
		"binomialDistributionSamples",
		"PoissonDistributionSamples",
		"geomDistributionSamples",
		"hyperDistributionSamples",
		"negbinomialDistributionSamples",
		"genericDistrSamples",
		"normalDistrSamples",
		"tDistrSamples",
		"chisqDistrSamples",
		"FDistrSamples",
		"exponentialDistrSamples",
		"uniformDistrSamples",
		"DgenericDistrSamples",
		"binomialDistrSamples",
		"PoissonDistrSamples",
		"geomDistrSamples",
		"negbinomialDistrSamples"
	],
	"rpois": [
		"PoissonDistributionSamples"
	],
	"rstudent": [
		"addObservationStatistics"
	],
	"rt": [
		"tDistributionSamples"
	],
	"runif": [
		"uniformDistributionSamples"
	],
	"rweibull": [
		"WeibullDistributionSamples"
	],
	"sample": [
		"normalDistributionSamples",
		"uniformDistributionSamples"
	],
	"save": [
		"saveDataSet",
		"Pindexnumbers"
	],
	"save_output": [
		"saveOutput",
		"saveOutputAs"
	],
	"save.image": [
		"saveWorkspace",
		"saveWorkspaceAs"
	],
	"scale": [
		"standardize",
		"CFA"
	],
	"scatter3d": [
		"Scatter3D"
	],
	"scatterplot": [
		"scatterPlot"
	],
	"scatterplotMatrix": [
		"scatterPlotMatrix"
	],
	"screeplot": [
		"principalComponents"
	],
	"sd": [
		"numericalSummaries",
		"statisticsTable"
	],
	"sem": [
		"CFA"
	],
	"seq": [
		"normalDistributionPlot",
		"tDistributionPlot",
		"chisqDistributionPlot",
		"FDistributionPlot",
		"exponentialDistributionPlot",
		"uniformDistributionPlot",
		"betaDistributionPlot",
		"CauchyDistributionPlot",
		"logisticDistributionPlot",
		"lognormalDistributionPlot",
		"gammaDistributionPlot",
		"WeibullDistributionPlot",
		"GumbelDistributionPlot",
		"resumenNumericoVDiscreta",
		"resumenNumericoVContinua"
	],
	"set.seed": [
		"setRandomSeed"
	],
	"setdiff": [
		"installPackages"
	],
	"setwd": [
		"Setwd"
	],
	"simpleTheme": [
		"Xyplot"
	],
	"Sindex": [
		"Sindexnumbers",
		"BCindexnumbers"
	],
	"stack": [
		"Stack"
	],
	"stem.leaf": [
		"stemAndLeaf"
	],
	"stepwise": [
		"stepwiseRegression"
	],
	"strings2factors": [
		"convertStrings2Factors"
	],
	"stripchart": [
		"stripChart"
	],
	"subset": [
		"viewData",
		"subsetDataSet",
		"intervaloConfianzaMediasIndependientes",
		"intervaloConfianza2Varianzas",
		"contrasteHipotesisMediasIndependientes",
		"contrasteHipotesis2Varianzas"
	],
	"sum": [
		"frequencyDistribution",
		"countMissing"
	],
	"summary": [
		"summarizeDataSet",
		"transformVariables",
		"oneWayAnova",
		"oneWayRepeatedMeasures",
		"twoWayRepeatedMeasures",
		"principalComponents",
		"CFA",
		"hclustSummary",
		"linearRegressionModel",
		"linearModel",
		"generalizedLinearModel",
		"multinomialLogitModel",
		"ordinalRegressionModel",
		"linearMixedModel",
		"generalizedLinearMixedModel",
		"summarizeModel",
		"transformResponse"
	],
	"support": [
		"DgenericDistrMass",
		"binomialDistrMass",
		"PoissonDistrMass",
		"geomDistrMass",
		"negbinomialDistrMass"
	],
	"symbox": [
		"Symbox"
	],
	"system.file": [
		"installPackages",
		"browseRcmdrHexSticker"
	],
	"t.test": [
		"singleSampleTTest",
		"independentSamplesTTest",
		"pairedTTest",
		"intervaloConfianzaMedia",
		"intervaloConfianzaMediasIndependientes",
		"intervaloConfianzaMediasPareadas",
		"contrasteHipotesisMedia",
		"contrasteHipotesisMediasIndependientes",
		"contrasteHipotesisMediasPareadas"
	],
	"Tapply": [
		"statisticsTable",
		"multiWayAnova",
		"twoVariancesFTest",
		"BartlettTest",
		"LeveneTest",
		"twoSampleWilcoxonTest",
		"KruskalWallisTest"
	],
	"Td": [
		"tDistrQuantiles",
		"tProbabilitiesInter",
		"tDistrPlot",
		"tDistrCharac",
		"tDistrSamples"
	],
	"textConnection": [
		"CFA"
	],
	"try": [
		"installPackages",
		"updatePackages"
	],
	"twolevelfactor.runs.test": [
		"randomnessFTest"
	],
	"unclass": [
		"principalComponents"
	],
	"Unif": [
		"uniformDistrQuantiles",
		"uniformProbabilitiesInter",
		"uniformDistrPlot",
		"uniformDistrCharac",
		"uniformDistrSamples"
	],
	"var": [
		"statisticsTable"
	],
	"var.test": [
		"twoVariancesFTest",
		"intervaloConfianza2Varianzas",
		"contrasteHipotesis2Varianzas"
	],
	"View": [
		"viewDataSet",
		"viewData",
		"listInstalledPackages"
	],
	"vif": [
		"VIF"
	],
	"VUM.test": [
		"intervaloConfianzaVarianza",
		"contrasteHipotesisVarianza"
	],
	"W.numSummary": [
		"resumenNumericoPonderada"
	],
	"wilcox.test": [
		"twoSampleWilcoxonTest",
		"onesampleWilcoxonTest",
		"pairedWilcoxonTest"
	],
	"with": [
		"sortDataSet",
		"Compute",
		"binVariable",
		"reorderFactor",
		"frequencyDistribution",
		"correlationTest",
		"singleSampleTTest",
		"pairedTTest",
		"oneWayAnova",
		"oneWayAnovaRE",
		"onesampleWilcoxonTest",
		"pairedWilcoxonTest",
		"FriedmanTest",
		"randomnessFTest",
		"randomnessNTest",
		"DotPlot",
		"Histogram",
		"DiscretePlot",
		"stemAndLeaf",
		"QQPlot",
		"linePlot",
		"PlotMeans",
		"barGraph",
		"pieChart",
		"binVariable2"
	],
	"within": [
		"RecodeDialog",
		"standardize",
		"numericToFactor",
		"characterToFactor",
		"dropUnusedFactorLevels",
		"deleteVariable",
		"principalComponents",
		"factorAnalysis",
		"addObservationStatistics",
		"normalDistributionSamples",
		"tDistributionSamples",
		"chisqDistributionSamples",
		"FDistributionSamples",
		"exponentialDistributionSamples",
		"uniformDistributionSamples",
		"betaDistributionSamples",
		"CauchyDistributionSamples",
		"logisticDistributionSamples",
		"lognormalDistributionSamples",
		"gammaDistributionSamples",
		"WeibullDistributionSamples",
		"GumbelDistributionSamples",
		"binomialDistributionSamples",
		"PoissonDistributionSamples",
		"geomDistributionSamples",
		"hyperDistributionSamples",
		"negbinomialDistributionSamples",
		"ConvertVariables",
		"numericToFactor2",
		"genericDistrSamples",
		"normalDistrSamples",
		"tDistrSamples",
		"chisqDistrSamples",
		"FDistrSamples",
		"exponentialDistrSamples",
		"uniformDistrSamples",
		"DgenericDistrSamples",
		"binomialDistrSamples",
		"PoissonDistrSamples",
		"geomDistrSamples",
		"negbinomialDistrSamples"
	],
	"write_PACKAGES": [
		"installPackages",
		"updatePackages"
	],
	"write.table": [
		"exportDataSet"
	],
	"x11": [
		"InfluencePlot",
		"InfluenceIndexPlot"
	],
	"xtabs": [
		"twoWayTable",
		"twoWayTableFromCounts",
		"multiWayTable",
		"multiWayAnova",
		"singleProportionTest",
		"twoSampleProportionsTest"
	],
	"xyplot": [
		"Xyplot"
	]
}; };
  __modules["vendor/rcmdr/data/tree.json"] = function(_req, module) { module.exports = [
	{
		"id": "selectActiveDataSet",
		"color": "charts.green",
		"icon": "database",
		"label": {
			"en": "Select active data set...",
			"es": "Seleccionar conjunto de datos activo..."
		}
	},
	{
		"id": "editDataSet",
		"color": "charts.green",
		"icon": "edit",
		"label": {
			"en": "Edit data set",
			"es": "Editar conjunto de datos"
		}
	},
	{
		"id": "viewDataSet",
		"color": "charts.green",
		"icon": "eye",
		"label": {
			"en": "View data set",
			"es": "Visualizar conjunto de datos"
		}
	},
	{
		"id": "selectActiveModel",
		"color": "charts.red",
		"icon": "beaker",
		"label": {
			"en": "Select active model...",
			"es": "Selecciona el modelo activo..."
		}
	},
	{
		"sep": true
	},
	{
		"label": {
			"en": "File",
			"es": "Fichero"
		},
		"color": "charts.blue",
		"icon": "file",
		"children": [
			{
				"id": "Setwd",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Change working directory...",
					"es": "Cambiar directorio de trabajo..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "loadLog",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Open script file...",
					"es": "Abrir archivo de instrucciones..."
				}
			},
			{
				"id": "saveLog",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save script...",
					"es": "Guardar las instrucciones..."
				}
			},
			{
				"id": "saveLogAs",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save script as...",
					"es": "Guardar las instrucciones como..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "loadRmd",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Open R Markdown file...",
					"es": "Abrir archivo R Markdown..."
				}
			},
			{
				"id": "loadRnw",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Open knitr file...",
					"es": "Abrir archivo knitr..."
				}
			},
			{
				"id": "saveRmd",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save R Markdown file...",
					"es": "Guardar fichero R Markdown..."
				}
			},
			{
				"id": "saveRnw",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save knitr file...",
					"es": "Guardar fichero knitr..."
				}
			},
			{
				"id": "saveRmdAs",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save R Markdown file as...",
					"es": "Guardar el fichero R Markdown como..."
				}
			},
			{
				"id": "saveRnwAs",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save knitr file as...",
					"es": "Guardar fichdero knitr como..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "saveOutput",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save output...",
					"es": "Guardar los resultados..."
				}
			},
			{
				"id": "saveOutputAs",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save output as...",
					"es": "Guardar los resultados como..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "saveWorkspace",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save R workspace...",
					"es": "Guardar el entorno de trabajo R..."
				}
			},
			{
				"id": "saveWorkspaceAs",
				"color": "charts.blue",
				"icon": "circle-filled",
				"label": {
					"en": "Save R workspace as...",
					"es": "Guardar el entorno de trabajo R como..."
				}
			},
			{
				"sep": true
			},
			{
				"label": {
					"en": "Exit",
					"es": "Salir"
				},
				"color": "charts.blue",
				"icon": "folder",
				"children": [
					{
						"id": "closeCommanderAndR",
						"color": "charts.blue",
						"icon": "circle-filled",
						"label": {
							"en": "From Commander and R",
							"es": "De Commander y R"
						}
					},
					{
						"id": "restartCommander",
						"color": "charts.blue",
						"icon": "circle-filled",
						"label": {
							"en": "Restart the Commander",
							"es": "Reiniciar R Commander"
						}
					}
				]
			}
		]
	},
	{
		"label": {
			"en": "Edit",
			"es": "Editar"
		},
		"color": "charts.yellow",
		"icon": "edit",
		"children": [
			{
				"id": "editMarkdown",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Edit R Markdown document",
					"es": "Editar el documento R Markdown"
				}
			},
			{
				"id": "editKnitr",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Edit knitr document",
					"es": "Editar documento knitr"
				}
			},
			{
				"id": "removeLastRmdBlock",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Remove last Markdown command block",
					"es": "Borrar el último bloque de instrucciones Markdown"
				}
			},
			{
				"id": "removeLastRmdSection",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Remove last Markdown section title",
					"es": "Borrar el título del último bloque de instrucciones Markdown"
				}
			},
			{
				"id": "removeLastRnwBlock",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Remove last knitr command block",
					"es": "Borrar el último bloque de instrucciones knitr"
				}
			},
			{
				"sep": true
			},
			{
				"id": "onCut",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Cut",
					"es": "Cortar"
				}
			},
			{
				"id": "onCopy",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Copy",
					"es": "Copiar"
				}
			},
			{
				"id": "onPaste",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Paste",
					"es": "Pegar"
				}
			},
			{
				"id": "onDelete",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Delete",
					"es": "Borrar"
				}
			},
			{
				"sep": true
			},
			{
				"id": "onFind",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Find...",
					"es": "Buscar..."
				}
			},
			{
				"id": "onSelectAll",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Select all",
					"es": "Seleccionar todo"
				}
			},
			{
				"sep": true
			},
			{
				"id": "onUndo",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Undo",
					"es": "Deshacer"
				}
			},
			{
				"id": "onRedo",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Redo",
					"es": "Rehacer"
				}
			},
			{
				"sep": true
			},
			{
				"id": "onClear",
				"color": "charts.yellow",
				"icon": "circle-filled",
				"label": {
					"en": "Clear window",
					"es": "Limpiar ventana"
				}
			}
		]
	},
	{
		"label": {
			"en": "Data",
			"es": "Datos"
		},
		"color": "charts.green",
		"icon": "database",
		"children": [
			{
				"id": "newDataSet",
				"color": "charts.green",
				"icon": "circle-filled",
				"label": {
					"en": "New data set...",
					"es": "Nuevo conjunto de datos..."
				}
			},
			{
				"id": "loadDataSet",
				"color": "charts.green",
				"icon": "circle-filled",
				"label": {
					"en": "Load data set...",
					"es": "Cargar conjunto de datos..."
				}
			},
			{
				"id": "mergeDataSets",
				"color": "charts.green",
				"icon": "circle-filled",
				"label": {
					"en": "Merge data sets...",
					"es": "Fusionar conjuntos de datos..."
				}
			},
			{
				"sep": true
			},
			{
				"label": {
					"en": "Import data",
					"es": "Importar datos"
				},
				"color": "charts.green",
				"icon": "folder",
				"children": [
					{
						"id": "readDataSet",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "from text file, clipboard, or URL...",
							"es": "desde archivo de texto, portapapeles o URL..."
						}
					},
					{
						"id": "importSPSS",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "from SPSS data set...",
							"es": "desde datos SPSS..."
						}
					},
					{
						"id": "importSAS",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "from SAS xport file...",
							"es": "desde un archivo SAS exportado..."
						}
					},
					{
						"id": "importSASb7dat",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "from SAS b7dat file...",
							"es": "desde un archivo SAS b7dat..."
						}
					},
					{
						"id": "importMinitab",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "from Minitab data set...",
							"es": "desde datos Minitab..."
						}
					},
					{
						"id": "importSTATA",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "from STATA data set...",
							"es": "desde datos STATA..."
						}
					},
					{
						"id": "importExcel",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "from Excel file...",
							"es": "desde un archivo de Excel..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Data in packages",
					"es": "Conjunto de datos en paquetes"
				},
				"color": "charts.green",
				"icon": "folder",
				"children": [
					{
						"id": "listDataSetsInPackages",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "List data sets in packages",
							"es": "Lista de conjuntos de datos en paquetes"
						}
					},
					{
						"id": "readDataFromPackage",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Read data set from an attached package...",
							"es": "Leer conjunto de datos desde paquete adjunto..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Active data set",
					"es": "Conjunto de datos activo"
				},
				"color": "charts.green",
				"icon": "folder",
				"children": [
					{
						"id": "viewData",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "View data...",
							"es": "Visualizar datos..."
						}
					},
					{
						"id": "selectActiveDataSet",
						"color": "charts.green",
						"icon": "database",
						"label": {
							"en": "Select active data set...",
							"es": "Seleccionar conjunto de datos activo..."
						}
					},
					{
						"id": "refreshActiveDataSet",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Refresh active data set",
							"es": "Actualizar conjunto de datos activo"
						}
					},
					{
						"id": "helpDataSet",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Help on active data set (if available)",
							"es": "Ayuda sobre el conjunto de datos activo (si es posible)"
						}
					},
					{
						"id": "variablesDataSet",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Variables in active data set",
							"es": "Variables del conjunto de datos activo"
						}
					},
					{
						"id": "setCaseNames",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Set case names...",
							"es": "Establecer nombres de casos..."
						}
					},
					{
						"id": "subsetDataSet",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Subset active data set...",
							"es": "Filtrar el conjunto de datos activo..."
						}
					},
					{
						"id": "sortDataSet",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Sort active data set...",
							"es": "Ordenar el conjunto de datos activo..."
						}
					},
					{
						"id": "Aggregate",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Aggregate variables in active data set...",
							"es": "Agregar variables del conjunto de datos activo..."
						}
					},
					{
						"id": "SelectRows",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Select row(s) from active data set...",
							"es": "Seleccionar fila(s) del conjunto de datos activo..."
						}
					},
					{
						"id": "RemoveRows",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Remove row(s) from active data set...",
							"es": "Borrar fila(s) del conjunto de datos activo..."
						}
					},
					{
						"id": "Stack",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Stack variables in active data set...",
							"es": "Apilar variables del conjunto de datos activo..."
						}
					},
					{
						"id": "filterNA",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Remove cases with missing data...",
							"es": "Eliminar los casos con valores omitidos..."
						}
					},
					{
						"id": "reshapeLong2Wide",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Reshape data set from long to wide format...",
							"es": "Reorganizar el conjunto de datos de formato largo a ancho ..."
						}
					},
					{
						"id": "reshapeWide2Long",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Reshape data set from wide to long format...",
							"es": "Reorganizar el conjunto de datos de formato ancho a largo ..."
						}
					},
					{
						"id": "convertStrings2Factors",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Convert all character variables to factors",
							"es": "Convertir todas las variables de caracteres en factores"
						}
					},
					{
						"id": "saveDataSet",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Save active data set...",
							"es": "Guardar el conjunto de datos activos..."
						}
					},
					{
						"id": "exportDataSet",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Export active data set...",
							"es": "Exportar el conjunto de datos activo..."
						}
					},
					{
						"id": "editDataValue",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Edit one value...",
							"es": "Editar un valor..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Manage variables in active data set",
					"es": "Modificar variables del conjunto de datos activo"
				},
				"color": "charts.green",
				"icon": "folder",
				"children": [
					{
						"id": "RecodeDialog",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Recode variables...",
							"es": "Recodificar variables..."
						}
					},
					{
						"id": "Compute",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Compute new variable...",
							"es": "Calcular una nueva variable..."
						}
					},
					{
						"id": "addObsNumbers",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Add observation numbers to data set",
							"es": "Añadir números de observaciones al conjunto de datos"
						}
					},
					{
						"id": "standardize",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Standardize variables...",
							"es": "Tipificar variables..."
						}
					},
					{
						"id": "numericToFactor",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Convert numeric variables to factors...",
							"es": "Convertir variable numérica en factor..."
						}
					},
					{
						"id": "characterToFactor",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Convert character variables to factors...",
							"es": "Convertir variables de caracteres en factores ..."
						}
					},
					{
						"id": "binVariable",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Bin numeric variable...",
							"es": "Segmentar variable numérica..."
						}
					},
					{
						"id": "reorderFactor",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Reorder factor levels...",
							"es": "Reordenar niveles de factor..."
						}
					},
					{
						"id": "dropUnusedFactorLevels",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Drop unused factor levels...",
							"es": "Descartar niveles sin uso..."
						}
					},
					{
						"id": "setContrasts",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Define contrasts for a factor...",
							"es": "Definir contrastes de un factor..."
						}
					},
					{
						"id": "renameVariables",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Rename variables...",
							"es": "Renombrar variables..."
						}
					},
					{
						"id": "deleteVariable",
						"color": "charts.green",
						"icon": "circle-filled",
						"label": {
							"en": "Delete variables from data set ...",
							"es": "Eliminar variables del conjunto de datos..."
						}
					}
				]
			}
		]
	},
	{
		"label": {
			"en": "Statistics",
			"es": "Estadísticos"
		},
		"color": "charts.purple",
		"icon": "graph",
		"children": [
			{
				"label": {
					"en": "Summaries",
					"es": "Resúmenes"
				},
				"color": "charts.purple",
				"icon": "folder",
				"children": [
					{
						"id": "summarizeDataSet",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Active data set",
							"es": "Conjunto de datos activo"
						}
					},
					{
						"id": "numericalSummaries",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Numerical summaries...",
							"es": "Resúmenes numéricos..."
						}
					},
					{
						"id": "frequencyDistribution",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Frequency distributions...",
							"es": "Distribución de frecuencias..."
						}
					},
					{
						"id": "countMissing",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Count missing observations",
							"es": "Número de observaciones ausentes"
						}
					},
					{
						"id": "statisticsTable",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Table of statistics...",
							"es": "Tabla de estadísticas..."
						}
					},
					{
						"id": "correlationMatrix",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Correlation matrix...",
							"es": "Matriz de correlaciones..."
						}
					},
					{
						"id": "correlationTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Correlation test...",
							"es": "Test de correlación..."
						}
					},
					{
						"id": "NormalityTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Test of normality...",
							"es": "Test de normalidad..."
						}
					},
					{
						"id": "transformVariables",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Transform toward normality...",
							"es": "Transformación para normalizar..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Contingency tables",
					"es": "Tablas de contingencia"
				},
				"color": "charts.purple",
				"icon": "folder",
				"children": [
					{
						"id": "twoWayTable",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Two-way table...",
							"es": "Tabla de doble entrada..."
						}
					},
					{
						"id": "twoWayTableFromCounts",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Two-way table from counts...",
							"es": "Tabla de doble entrada desde frecuencias..."
						}
					},
					{
						"id": "multiWayTable",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Multi-way table...",
							"es": "Tabla de entradas múltiples..."
						}
					},
					{
						"id": "enterTable",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Enter and analyze two-way table...",
							"es": "Introducir y analizar una tabla de doble entrada..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Means",
					"es": "Medias"
				},
				"color": "charts.purple",
				"icon": "folder",
				"children": [
					{
						"id": "singleSampleTTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Single-sample t-test...",
							"es": "Test t para una muestra..."
						}
					},
					{
						"id": "independentSamplesTTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Independent samples t-test...",
							"es": "Test t para muestras independientes..."
						}
					},
					{
						"id": "pairedTTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Paired t-test...",
							"es": "Test t para datos relacionados..."
						}
					},
					{
						"id": "oneWayAnova",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "One-way ANOVA...",
							"es": "ANOVA de un factor..."
						}
					},
					{
						"id": "multiWayAnova",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Multi-way ANOVA...",
							"es": "ANOVA de múltiples factores..."
						}
					},
					{
						"id": "oneWayRepeatedMeasures",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "One-factor repeated-measures ANOVA/ANCOVA...",
							"es": "ANOVA/ANCOVA de un factor con medidas repetidas..."
						}
					},
					{
						"id": "twoWayRepeatedMeasures",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Two-factor repeated-measures ANOVA/ANCOVA...",
							"es": "ANOVA/ANCOVA de dos factores con medidas repetidas..."
						}
					},
					{
						"id": "oneWayAnovaRE",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "One-Way ANOVA with random effects...",
							"es": "ANOVA de un factor con efectos aleatorios..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Proportions",
					"es": "Proporciones"
				},
				"color": "charts.purple",
				"icon": "folder",
				"children": [
					{
						"id": "singleProportionTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Single-sample proportion test...",
							"es": "Test de proporciones para una muestra..."
						}
					},
					{
						"id": "twoSampleProportionsTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Two-sample proportions test...",
							"es": "Test de proporciones para dos muestras..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Variances",
					"es": "Varianzas"
				},
				"color": "charts.purple",
				"icon": "folder",
				"children": [
					{
						"id": "twoVariancesFTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Two-variances F-test...",
							"es": "Test F para dos varianzas..."
						}
					},
					{
						"id": "BartlettTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Bartlett's test...",
							"es": "Test de Bartlett..."
						}
					},
					{
						"id": "LeveneTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Levene's test...",
							"es": "Test de Levene..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Nonparametric tests",
					"es": "Test no paramétricos"
				},
				"color": "charts.purple",
				"icon": "folder",
				"children": [
					{
						"id": "twoSampleWilcoxonTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Two-sample Wilcoxon test...",
							"es": "Test de Wilcoxon para dos muestras..."
						}
					},
					{
						"id": "onesampleWilcoxonTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Single-sample Wilcoxon test...",
							"es": "Test de Wilcoxon para una muestra..."
						}
					},
					{
						"id": "pairedWilcoxonTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Paired-samples Wilcoxon test...",
							"es": "Test de Wilcoxon para muestras pareadas..."
						}
					},
					{
						"id": "KruskalWallisTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Kruskal-Wallis test...",
							"es": "Test de Kruskal-Wallis..."
						}
					},
					{
						"id": "FriedmanTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Friedman rank-sum test...",
							"es": "Test de suma de rangos de Friedman..."
						}
					},
					{
						"id": "randomnessFTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Randomness test for two level factor...",
							"es": "Test de aleatoriedad para un factor de dos niveles..."
						}
					},
					{
						"id": "randomnessNTest",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Randomness test for numeric variable...",
							"es": "Test de aleatoriedad para una variable numérica..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Dimensional analysis",
					"es": "Análisis dimensional"
				},
				"color": "charts.purple",
				"icon": "folder",
				"children": [
					{
						"id": "Reliability",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Scale reliability...",
							"es": "Fiabilidad de escala..."
						}
					},
					{
						"id": "principalComponents",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Principal-components analysis...",
							"es": "Análisis de componentes principales..."
						}
					},
					{
						"id": "factorAnalysis",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Factor analysis...",
							"es": "Análisis factorial..."
						}
					},
					{
						"id": "CFA",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Confirmatory factor analysis...",
							"es": "Análisis confirmatorio factorial..."
						}
					},
					{
						"label": {
							"en": "Cluster analysis",
							"es": "Análisis de agrupación"
						},
						"color": "charts.purple",
						"icon": "folder",
						"children": [
							{
								"id": "kmeansClustering",
								"color": "charts.purple",
								"icon": "circle-filled",
								"label": {
									"en": "k-means cluster analysis...",
									"es": "Agrupación por k-medias..."
								}
							},
							{
								"id": "hierarchicalCluster",
								"color": "charts.purple",
								"icon": "circle-filled",
								"label": {
									"en": "Hierarchical cluster analysis...",
									"es": "Agrupación jerárquica..."
								}
							},
							{
								"id": "hclustSummary",
								"color": "charts.purple",
								"icon": "circle-filled",
								"label": {
									"en": "Summarize hierarchical clustering...",
									"es": "Resumir la agrupación jerárquica..."
								}
							},
							{
								"id": "appendHclustGroup",
								"color": "charts.purple",
								"icon": "circle-filled",
								"label": {
									"en": "Add hierarchical clustering to data set...",
									"es": "Agregar la agrupación jerárquica al conjunto de datos..."
								}
							}
						]
					}
				]
			},
			{
				"label": {
					"en": "Fit models",
					"es": "Ajuste de modelos"
				},
				"color": "charts.purple",
				"icon": "folder",
				"children": [
					{
						"id": "linearRegressionModel",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Linear regression...",
							"es": "Regresión lineal..."
						}
					},
					{
						"id": "linearModel",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Linear model...",
							"es": "Modelo lineal..."
						}
					},
					{
						"id": "generalizedLinearModel",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Generalized linear model...",
							"es": "Modelo lineal generalizado..."
						}
					},
					{
						"id": "multinomialLogitModel",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Multinomial logit model...",
							"es": "Modelo logit multinominal..."
						}
					},
					{
						"id": "ordinalRegressionModel",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Ordinal regression model...",
							"es": "Modelo ordinal de regresión ..."
						}
					},
					{
						"id": "linearMixedModel",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Linear mixed model...",
							"es": "Modelo lineal mixto..."
						}
					},
					{
						"id": "generalizedLinearMixedModel",
						"color": "charts.purple",
						"icon": "circle-filled",
						"label": {
							"en": "Generalized linear mixed model...",
							"es": "Modelo lineal mixto generalizado..."
						}
					}
				]
			}
		]
	},
	{
		"label": {
			"en": "Graphs",
			"es": "Gráficas"
		},
		"color": "charts.orange",
		"icon": "graph-line",
		"children": [
			{
				"id": "setPalette",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Color palette...",
					"es": "Gama de colores..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "indexPlot",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Index plot...",
					"es": "Gráfica secuencial..."
				}
			},
			{
				"id": "DotPlot",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Dot plot...",
					"es": "Diagrama de puntos..."
				}
			},
			{
				"id": "Histogram",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Histogram...",
					"es": "Histograma..."
				}
			},
			{
				"id": "DiscretePlot",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Plot discrete numeric variable...",
					"es": "Dibujar una variable numérica discreta..."
				}
			},
			{
				"id": "DensityPlot",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Density estimate...",
					"es": "Estimar densidad..."
				}
			},
			{
				"id": "stemAndLeaf",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Stem-and-leaf display...",
					"es": "Gráfica de tallos y hojas..."
				}
			},
			{
				"id": "boxPlot",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Boxplot...",
					"es": "Diagrama de caja..."
				}
			},
			{
				"id": "QQPlot",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Quantile-comparison plot...",
					"es": "Gráfica de comparación de cuantiles..."
				}
			},
			{
				"id": "Symbox",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Symmetry boxplot...",
					"es": "Diagrama de caja de simetría..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "scatterPlot",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Scatterplot...",
					"es": "Diagrama de dispersión..."
				}
			},
			{
				"id": "scatterPlotMatrix",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Scatterplot matrix...",
					"es": "Matriz de diagramas de dispersión..."
				}
			},
			{
				"id": "linePlot",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Line graph...",
					"es": "Gráfica lineal..."
				}
			},
			{
				"id": "Xyplot",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "XY conditioning plot...",
					"es": "Gráfica XY..."
				}
			},
			{
				"id": "PlotMeans",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Plot of means...",
					"es": "Gráfica de las medias..."
				}
			},
			{
				"id": "stripChart",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Strip chart...",
					"es": "Diagrama de puntos..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "barGraph",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Bar graph...",
					"es": "Gráfica de barras..."
				}
			},
			{
				"id": "pieChart",
				"color": "charts.orange",
				"icon": "circle-filled",
				"label": {
					"en": "Pie chart...",
					"es": "Gráfica de sectores..."
				}
			},
			{
				"sep": true
			},
			{
				"label": {
					"en": "3D graph",
					"es": "Gráficos 3D"
				},
				"color": "charts.orange",
				"icon": "folder",
				"children": [
					{
						"id": "Scatter3D",
						"color": "charts.orange",
						"icon": "circle-filled",
						"label": {
							"en": "3D scatterplot...",
							"es": "Diagrama de dispersión en 3D..."
						}
					},
					{
						"id": "Identify3D",
						"color": "charts.orange",
						"icon": "circle-filled",
						"label": {
							"en": "Identify observations with mouse",
							"es": "Identificar observaciones con el ratón"
						}
					},
					{
						"id": "saveRglGraph",
						"color": "charts.orange",
						"icon": "circle-filled",
						"label": {
							"en": "Save graph to file",
							"es": "Guardar gráfico en archivo"
						}
					}
				]
			},
			{
				"label": {
					"en": "Save graph to file",
					"es": "Guardar gráfico en archivo"
				},
				"color": "charts.orange",
				"icon": "folder",
				"children": [
					{
						"id": "saveBitmap",
						"color": "charts.orange",
						"icon": "circle-filled",
						"label": {
							"en": "as bitmap...",
							"es": "como mapa de bits..."
						}
					},
					{
						"id": "savePDF",
						"color": "charts.orange",
						"icon": "circle-filled",
						"label": {
							"en": "as PDF/Postscript/EPS...",
							"es": "como PDF/Postscript/EPS..."
						}
					},
					{
						"id": "saveRglGraph@2",
						"target": "saveRglGraph",
						"color": "charts.orange",
						"icon": "circle-filled",
						"label": {
							"en": "3D RGL graph...",
							"es": "Gráfica 3D RGL..."
						}
					}
				]
			}
		]
	},
	{
		"label": {
			"en": "Models",
			"es": "Modelos"
		},
		"color": "charts.red",
		"icon": "beaker",
		"children": [
			{
				"id": "selectActiveModel",
				"color": "charts.red",
				"icon": "beaker",
				"label": {
					"en": "Select active model...",
					"es": "Selecciona el modelo activo..."
				}
			},
			{
				"id": "summarizeModel",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Summarize model",
					"es": "Resumir el modelo"
				}
			},
			{
				"id": "compareCoefficients",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Compare model coefficients...",
					"es": "Comparar coeficientes del modelo..."
				}
			},
			{
				"id": "addObservationStatistics",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Add observation statistics to data...",
					"es": "Añadir las estadísticas de las observaciones a los datos..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "aic",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Akaike Information Criterion (AIC)",
					"es": "Criterio de Información de Akaike (AIC)"
				}
			},
			{
				"id": "bic",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Bayesian Information Criterion (BIC)",
					"es": "Criterio de Información Bayesiano (BIC)"
				}
			},
			{
				"id": "stepwiseRegression",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Stepwise model selection...",
					"es": "Selección de modelo paso a paso..."
				}
			},
			{
				"id": "subsetRegression",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Subset model selection...",
					"es": "Selección de modelo..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "confidenceIntervals",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Confidence intervals...",
					"es": "Intervalos de confianza..."
				}
			},
			{
				"id": "Bootstrap",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Bootstrap confidence intervals...",
					"es": "Intervalo de confianza bootstrap..."
				}
			},
			{
				"id": "DeltaMethodConfInt",
				"color": "charts.red",
				"icon": "circle-filled",
				"label": {
					"en": "Delta method confidence interval...",
					"es": "Intervalo de confianza método delta..."
				}
			},
			{
				"label": {
					"en": "Hypothesis tests",
					"es": "Test de hipótesis"
				},
				"color": "charts.red",
				"icon": "folder",
				"children": [
					{
						"id": "anovaTable",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "ANOVA table...",
							"es": "Tabla ANOVA..."
						}
					},
					{
						"id": "compareModels",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Compare two models...",
							"es": "Comparar dos modelos..."
						}
					},
					{
						"id": "testLinearHypothesis",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Linear hypothesis...",
							"es": "Hipótesis lineal..."
						}
					}
				]
			},
			{
				"sep": true
			},
			{
				"label": {
					"en": "Numerical diagnostics",
					"es": "Diagnósticos numéricos"
				},
				"color": "charts.red",
				"icon": "folder",
				"children": [
					{
						"id": "VIF",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Variance-inflation factors",
							"es": "Factores de inflación de varianza"
						}
					},
					{
						"id": "BreuschPaganTest",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Breusch-Pagan test for heteroscedasticity...",
							"es": "Test de Breusch-Pagan para heteroscedasticidad..."
						}
					},
					{
						"id": "DurbinWatsonTest",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Durbin-Watson test for autocorrelation...",
							"es": "Test de Durbin-Watson para autocorrelación..."
						}
					},
					{
						"id": "RESETtest",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "RESET test for nonlinearity...",
							"es": "Test RESET de no linealidad..."
						}
					},
					{
						"id": "OutlierTest",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Bonferroni outlier test",
							"es": "Test de valores atípicos de Bonferroni"
						}
					},
					{
						"id": "transformResponse",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Response transformation...",
							"es": "Transformación de la respuesta..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Graphs",
					"es": "Gráficas"
				},
				"color": "charts.red",
				"icon": "folder",
				"children": [
					{
						"id": "plotModel",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Basic diagnostic plots",
							"es": "Gráficas básicas de diagnóstico"
						}
					},
					{
						"id": "residualQQPlot",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Residual quantile-comparison plot...",
							"es": "Gráfica de comparación de cuantiles de los residuos..."
						}
					},
					{
						"id": "CRPlots",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Component+residual plots...",
							"es": "Gráfica de componentes+residuos..."
						}
					},
					{
						"id": "CRPlot3D",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "3D Component+residual plot...",
							"es": "Gráfica 3D de componentes+residuos..."
						}
					},
					{
						"id": "AVPlots",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Added-variable plots...",
							"es": "Gráfica de variables agregadas..."
						}
					},
					{
						"id": "AVPlot3D",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "3D added-variable plot...",
							"es": "Gráfica 3D de variable agregada..."
						}
					},
					{
						"id": "InfluencePlot",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Influence plot...",
							"es": "Gráfica de influencia..."
						}
					},
					{
						"id": "InfluenceIndexPlot",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Influence index plot...",
							"es": "Gráfica de índice de influencia..."
						}
					},
					{
						"id": "effectPlots",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Effect plots...",
							"es": "Gráfica de los efectos..."
						}
					},
					{
						"id": "predictorEffectPlots",
						"color": "charts.red",
						"icon": "circle-filled",
						"label": {
							"en": "Predictor effect plots...",
							"es": "Gráfica de efectos del predictor..."
						}
					}
				]
			}
		]
	},
	{
		"label": {
			"en": "Distributions",
			"es": "Distribuciones"
		},
		"color": "terminal.ansiCyan",
		"icon": "pulse",
		"children": [
			{
				"id": "setRandomSeed",
				"color": "terminal.ansiCyan",
				"icon": "circle-filled",
				"label": {
					"en": "Set random number generator seed...",
					"es": "Establecer la semilla del generador de números aleatorios..."
				}
			},
			{
				"label": {
					"en": "Continuous distributions",
					"es": "Distribuciones continuas"
				},
				"color": "terminal.ansiCyan",
				"icon": "folder",
				"children": [
					{
						"label": {
							"en": "Normal distribution",
							"es": "Distribución normal"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "normalQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Normal quantiles...",
									"es": "Cuantiles normales..."
								}
							},
							{
								"id": "normalProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Normal probabilities...",
									"es": "Probabilidades normales acumuladas..."
								}
							},
							{
								"id": "normalDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot normal distribution...",
									"es": "Gráfica de la distribución normal..."
								}
							},
							{
								"id": "normalDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from normal distribution...",
									"es": "Muestra de una distribución normal..."
								}
							}
						]
					},
					{
						"label": {
							"en": "t distribution",
							"es": "Distribución t"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "tQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "t quantiles...",
									"es": "Cuantiles t..."
								}
							},
							{
								"id": "tProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "t probabilities...",
									"es": "Probabilidades t acumuladas..."
								}
							},
							{
								"id": "tDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot t distribution...",
									"es": "Gráfica de la distribución t..."
								}
							},
							{
								"id": "tDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from t distribution...",
									"es": "Muestra de una distribución t..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Chi-squared distribution",
							"es": "Distribución Chi-cuadrado"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "chisqQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Chi-squared quantiles...",
									"es": "Cuantiles Chi-cuadrado..."
								}
							},
							{
								"id": "chisqProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Chi-squared probabilities...",
									"es": "Probabilidades Chi-cuadrado acumuladas..."
								}
							},
							{
								"id": "chisqDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot chi-squared distribution...",
									"es": "Gráfica de la distribución Chi-cuadrado..."
								}
							},
							{
								"id": "chisqDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from chi-squared distribution...",
									"es": "Muestra de una distribución Chi-cuadrado..."
								}
							}
						]
					},
					{
						"label": {
							"en": "F distribution",
							"es": "Distribución F"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "FQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "F quantiles...",
									"es": "Cuantiles F..."
								}
							},
							{
								"id": "FProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "F probabilities...",
									"es": "Probabilidades F acumuladas..."
								}
							},
							{
								"id": "FDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot F distribution...",
									"es": "Gráfica de la distribución F..."
								}
							},
							{
								"id": "FDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from F distribution...",
									"es": "Muestra de una distribución F..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Exponential distribution",
							"es": "Distribución exponencial"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "exponentialQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Exponential quantiles...",
									"es": "Cuantiles exponenciales..."
								}
							},
							{
								"id": "exponentialProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Exponential probabilities...",
									"es": "Probabilidades exponenciales acumuladas..."
								}
							},
							{
								"id": "exponentialDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot exponential distribution...",
									"es": "Gráfica de la distribución exponencial..."
								}
							},
							{
								"id": "exponentialDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from exponential distribution...",
									"es": "Muestra de una distribución exponencial..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Uniform distribution",
							"es": "Distribución uniforme"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "uniformQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Uniform quantiles...",
									"es": "Cuantiles uniformes..."
								}
							},
							{
								"id": "uniformProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Uniform probabilities...",
									"es": "Probabilidades uniformes acumuladas..."
								}
							},
							{
								"id": "uniformDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot uniform distribution...",
									"es": "Gráfica de la distribución uniforme..."
								}
							},
							{
								"id": "uniformDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from uniform distribution...",
									"es": "Muestra de una distribución uniforme..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Beta distribution",
							"es": "Distribución beta"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "betaQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Beta quantiles...",
									"es": "Cuantiles beta..."
								}
							},
							{
								"id": "betaProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Beta probabilities...",
									"es": "Probabilidades beta acumuladas..."
								}
							},
							{
								"id": "betaDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot beta distribution...",
									"es": "Gráfica de la distribución beta..."
								}
							},
							{
								"id": "betaDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from beta distribution...",
									"es": "Muestra de una distribución beta..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Cauchy distribution",
							"es": "Distribución de Cauchy"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "CauchyQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Cauchy quantiles...",
									"es": "Cuantiles de Cauchy..."
								}
							},
							{
								"id": "CauchyProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Cauchy probabilities...",
									"es": "Probabilidades de Cauchy acumuladas..."
								}
							},
							{
								"id": "CauchyDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot Cauchy distribution...",
									"es": "Gráfica de la distribución de Cauchy..."
								}
							},
							{
								"id": "CauchyDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from Cauchy distribution...",
									"es": "Muestra de una distribución de Cauchy..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Logistic distribution",
							"es": "Distribución logística"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "logisticQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Logistic quantiles...",
									"es": "Cuantiles logísticos..."
								}
							},
							{
								"id": "logisticProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Logistic probabilities...",
									"es": "Probabilidades logísticas acumuladas..."
								}
							},
							{
								"id": "logisticDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot logistic distribution...",
									"es": "Gráfica de la distribución logística..."
								}
							},
							{
								"id": "logisticDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from logistic distribution...",
									"es": "Muestra de una distribución logística..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Lognormal distribution",
							"es": "Distribución lognormal"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "lognormalQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Lognormal quantiles...",
									"es": "Cuantiles lognormal..."
								}
							},
							{
								"id": "lognormalProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Lognormal probabilities...",
									"es": "Probabilidades lognormal acumuladas..."
								}
							},
							{
								"id": "lognormalDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot lognormal distribution...",
									"es": "Gráfica de la distribución lognormal..."
								}
							},
							{
								"id": "lognormalDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from lognormal distribution...",
									"es": "Muestra de una distribución lognormal..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Gamma distribution",
							"es": "Distribución gamma"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "gammaQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Gamma quantiles...",
									"es": "Cuantiles gamma..."
								}
							},
							{
								"id": "gammaProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Gamma probabilities...",
									"es": "Probabilidades gamma acumuladas..."
								}
							},
							{
								"id": "gammaDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot gamma distribution...",
									"es": "Gráfica de la distribución gamma..."
								}
							},
							{
								"id": "gammaDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from gamma distribution...",
									"es": "Muestra de una distribución gamma..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Weibull distribution",
							"es": "Distribución Weibull"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "WeibullQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Weibull quantiles...",
									"es": "Cuantiles Weibull..."
								}
							},
							{
								"id": "WeibullProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Weibull probabilities...",
									"es": "Probabilidades Weibull acumuladas..."
								}
							},
							{
								"id": "WeibullDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot Weibull distribution...",
									"es": "Gráfica de la distribución Weibull..."
								}
							},
							{
								"id": "WeibullDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from Weibull distribution...",
									"es": "Muestra de una distribución Weibull..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Gumbel distribution",
							"es": "Distribución Gumbel"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "GumbelQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Gumbel quantiles...",
									"es": "Cuantiles Gumbel..."
								}
							},
							{
								"id": "GumbelProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Gumbel probabilities...",
									"es": "Probabilidades Gumbel acumuladas..."
								}
							},
							{
								"id": "GumbelDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot Gumbel distribution...",
									"es": "Gráfica de la distribución Gumbel..."
								}
							},
							{
								"id": "GumbelDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from Gumbel distribution...",
									"es": "Muestra de una distribución Gumbel..."
								}
							}
						]
					}
				]
			},
			{
				"label": {
					"en": "Discrete distributions",
					"es": "Distribuciones discretas"
				},
				"color": "terminal.ansiCyan",
				"icon": "folder",
				"children": [
					{
						"label": {
							"en": "Binomial distribution",
							"es": "Distribución binomial"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "binomialQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Binomial quantiles...",
									"es": "Cuantiles binomiales..."
								}
							},
							{
								"id": "binomialProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Binomial tail probabilities...",
									"es": "Probabilidades binomiales acumuladas..."
								}
							},
							{
								"id": "binomialMass",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Binomial probabilities...",
									"es": "Probabilidades binomiales..."
								}
							},
							{
								"id": "binomialDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot binomial distribution...",
									"es": "Gráfica de la distribución binomial..."
								}
							},
							{
								"id": "binomialDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from binomial distribution...",
									"es": "Muestra de una distribución binomial..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Poisson distribution",
							"es": "Distribución de Poisson"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "PoissonQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Poisson quantiles...",
									"es": "Cuantiles de Poisson..."
								}
							},
							{
								"id": "PoissonProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Poisson tail probabilities...",
									"es": "Probabilidades de Poisson acumuladas..."
								}
							},
							{
								"id": "PoissonMass",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Poisson probabilities...",
									"es": "Probabilidades de Poisson..."
								}
							},
							{
								"id": "PoissonDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot Poisson distribution...",
									"es": "Gráfica de la distribución de Poisson..."
								}
							},
							{
								"id": "PoissonDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from Poisson distribution...",
									"es": "Muestra de una distribución de Poisson..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Geometric distribution",
							"es": "Distribución geométrica"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "geomQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Geometric quantiles...",
									"es": "Cuantiles geométricos..."
								}
							},
							{
								"id": "geomProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Geometric tail probabilities...",
									"es": "Probabilidades geométricas acumuladas..."
								}
							},
							{
								"id": "geomMass",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Geometric probabilities...",
									"es": "Probabilidades geométricas..."
								}
							},
							{
								"id": "geomDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot geometric distribution...",
									"es": "Gráfica de la distribución geométrica..."
								}
							},
							{
								"id": "geomDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from geometric distribution...",
									"es": "Muestra de una distribución geométrica..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Hypergeometric distribution",
							"es": "Distribución hipergeométrica"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "hyperQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Hypergeometric quantiles...",
									"es": "Cuantiles hipergeométricos..."
								}
							},
							{
								"id": "hyperProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Hypergeometric tail probabilities...",
									"es": "Probabilidades hipergeométricas acumuladas..."
								}
							},
							{
								"id": "hyperMass",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Hypergeometric probabilities...",
									"es": "Probabilidades hipergeométricas..."
								}
							},
							{
								"id": "hyperDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot hypergeometric distribution...",
									"es": "Gráfica de la distribución hipergeométrica..."
								}
							},
							{
								"id": "hyperDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from hypergeometric distribution...",
									"es": "Muestra de una distribución hipergeométrica..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Negative binomial distribution",
							"es": "Distribución binomial negativa"
						},
						"color": "terminal.ansiCyan",
						"icon": "folder",
						"children": [
							{
								"id": "negbinomialQuantiles",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Negative binomial quantiles...",
									"es": "Cuantiles binomiales negativos..."
								}
							},
							{
								"id": "negbinomialProbabilities",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Negative binomial tail probabilities...",
									"es": "Probabilidades binomiales negativas acumuladas..."
								}
							},
							{
								"id": "negbinomialMass",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Negative binomial probabilities...",
									"es": "Probabilidades binomiales negativas..."
								}
							},
							{
								"id": "negbinomialDistributionPlot",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Plot negative binomial distribution...",
									"es": "Gráfica de la distribución binomial negativa..."
								}
							},
							{
								"id": "negbinomialDistributionSamples",
								"color": "terminal.ansiCyan",
								"icon": "circle-filled",
								"label": {
									"en": "Sample from negative binomial distribution...",
									"es": "Muestra de una distribución binomial negativa..."
								}
							}
						]
					}
				]
			}
		]
	},
	{
		"label": {
			"en": "Basic Statistics",
			"es": "Estadística Básica"
		},
		"color": "terminal.ansiYellow",
		"icon": "book",
		"children": [
			{
				"label": {
					"en": "Data",
					"es": "Datos"
				},
				"color": "terminal.ansiYellow",
				"icon": "folder",
				"children": [
					{
						"id": "newDataSet2",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "New data set...",
							"es": "Nuevo conjunto de datos..."
						}
					},
					{
						"id": "loadDataSet",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Load data set...",
							"es": "Cargar conjunto de datos..."
						}
					},
					{
						"id": "mergeDataSets",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Merge data sets...",
							"es": "Fusionar conjuntos de datos..."
						}
					},
					{
						"sep": true
					},
					{
						"id": "readDataSet@2",
						"target": "readDataSet",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Import data from text file, clipboard, or URL...",
							"es": "Importar datos desde archivo de texto, portapapeles o URL..."
						}
					},
					{
						"label": {
							"en": "Data in packages",
							"es": "Conjunto de datos en paquetes"
						},
						"color": "terminal.ansiYellow",
						"icon": "folder",
						"children": [
							{
								"id": "listDataSetsInPackages",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "List data sets in packages",
									"es": "Lista de conjuntos de datos en paquetes"
								}
							},
							{
								"id": "readDataFromPackage",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Read data set from an attached package...",
									"es": "Leer conjunto de datos desde paquete adjunto..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Active data set",
							"es": "Conjunto de datos activo"
						},
						"color": "terminal.ansiYellow",
						"icon": "folder",
						"children": [
							{
								"id": "viewData",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "View data...",
									"es": "Visualizar datos..."
								}
							},
							{
								"id": "selectActiveDataSet",
								"color": "terminal.ansiYellow",
								"icon": "database",
								"label": {
									"en": "Select active data set...",
									"es": "Seleccionar conjunto de datos activo..."
								}
							},
							{
								"id": "refreshActiveDataSet",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Refresh active data set",
									"es": "Actualizar conjunto de datos activo"
								}
							},
							{
								"id": "helpDataSet",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Help on active data set (if available)",
									"es": "Ayuda sobre el conjunto de datos activo (si es posible)"
								}
							},
							{
								"id": "variablesandtypesDataSet",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Variables and types in active data set",
									"es": "Variables y tipos del conjunto de datos activo"
								}
							},
							{
								"id": "setCaseNames",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Set case names...",
									"es": "Establecer nombres de casos..."
								}
							},
							{
								"id": "subsetDataSet",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Subset active data set...",
									"es": "Filtrar el conjunto de datos activo..."
								}
							},
							{
								"id": "sortDataSet",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Sort active data set...",
									"es": "Ordenar el conjunto de datos activo..."
								}
							},
							{
								"id": "RemoveRows",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Remove row(s) from active data set...",
									"es": "Borrar fila(s) del conjunto de datos activo..."
								}
							},
							{
								"id": "filterNA",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Remove cases with missing data...",
									"es": "Eliminar los casos con valores omitidos..."
								}
							},
							{
								"id": "saveDataSet",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Save active data set...",
									"es": "Guardar el conjunto de datos activos..."
								}
							},
							{
								"id": "exportDataSet",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Export active data set...",
									"es": "Exportar el conjunto de datos activo..."
								}
							}
						]
					},
					{
						"label": {
							"en": "Manage variables in active data set",
							"es": "Modificar variables del conjunto de datos activo"
						},
						"color": "terminal.ansiYellow",
						"icon": "folder",
						"children": [
							{
								"id": "ConvertVariables",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Change variables type...",
									"es": "Cambiar tipo de variables..."
								}
							},
							{
								"id": "RecodeDialog",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Recode variables...",
									"es": "Recodificar variables..."
								}
							},
							{
								"id": "Compute",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Compute new variable...",
									"es": "Calcular una nueva variable..."
								}
							},
							{
								"id": "addObsNumbers",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Add observation numbers to data set",
									"es": "Añadir números de observaciones al conjunto de datos"
								}
							},
							{
								"id": "standardize",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Standardize variables...",
									"es": "Tipificar variables..."
								}
							},
							{
								"id": "numericToFactor2",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Convert numeric variables to factors...",
									"es": "Convertir variable numérica en factor..."
								}
							},
							{
								"id": "binVariable2",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Bin numeric variable...",
									"es": "Segmentar variable numérica..."
								}
							},
							{
								"id": "reorderFactors",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Reorder factor levels...",
									"es": "Reordenar niveles de factor..."
								}
							},
							{
								"id": "dropUnusedFactorLevels",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Drop unused factor levels...",
									"es": "Descartar niveles sin uso..."
								}
							},
							{
								"id": "renameVariables",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Rename variables...",
									"es": "Renombrar variables..."
								}
							},
							{
								"id": "deleteVariable",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Delete variables from data set ...",
									"es": "Eliminar variables del conjunto de datos..."
								}
							}
						]
					}
				]
			},
			{
				"label": {
					"en": "Index Numbers",
					"es": "Números Índice"
				},
				"color": "terminal.ansiYellow",
				"icon": "folder",
				"children": [
					{
						"id": "Sindexnumbers",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Simple index numbers...",
							"es": "Números índice simples..."
						}
					},
					{
						"id": "Cindexnumbers",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Complex index numbers...",
							"es": "Números índice complejos..."
						}
					},
					{
						"id": "BCindexnumbers",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Base change...",
							"es": "Cambio de base..."
						}
					},
					{
						"id": "Pindexnumbers",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Price index...",
							"es": "Índice de precios..."
						}
					},
					{
						"id": "Deflation",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Deflation...",
							"es": "Deflación..."
						}
					}
				]
			},
			{
				"label": {
					"en": "Descriptive Statistics",
					"es": "Estadística Descriptiva"
				},
				"color": "terminal.ansiYellow",
				"icon": "folder",
				"children": [
					{
						"id": "summarizeDataSet",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Active data set",
							"es": "Conjunto de datos activo"
						}
					},
					{
						"id": "resumenVariablesCualitativas",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Frequency distributions for qualitative variables...",
							"es": "Distribuciones de frecuencia variables cualitativas..."
						}
					},
					{
						"id": "resumenNumericoVDiscreta",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Numerical summaries - Discrete variables...",
							"es": "Resúmenes numéricos - Variables discretas..."
						}
					},
					{
						"id": "resumenNumericoVContinua",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Numerical summaries...",
							"es": "Resúmenes numéricos..."
						}
					},
					{
						"id": "resumenNumericoPonderada",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Numerical summaries - Weighted variables...",
							"es": "Resúmenes numéricos - Variables ponderadas..."
						}
					},
					{
						"id": "resumenDatosTabulados",
						"color": "terminal.ansiYellow",
						"icon": "circle-filled",
						"label": {
							"en": "Numerical summaries - Tabulated data...",
							"es": "Resúmenes numéricos - Datos tabulados..."
						}
					},
					{
						"label": {
							"en": "Contingency tables",
							"es": "Tablas de contingencia"
						},
						"color": "terminal.ansiYellow",
						"icon": "folder",
						"children": [
							{
								"id": "twoWayTable",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Two-way table...",
									"es": "Tabla de doble entrada..."
								}
							},
							{
								"id": "multiWayTable",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Multi-way table...",
									"es": "Tabla de entradas múltiples..."
								}
							},
							{
								"id": "enterTable",
								"color": "terminal.ansiYellow",
								"icon": "circle-filled",
								"label": {
									"en": "Enter and analyze two-way table...",
									"es": "Introducir y analizar una tabla de doble entrada..."
								}
							}
						]
					}
				]
			},
			{
				"label": {
					"en": "Random Variables",
					"es": "Variables Aleatorias"
				},
				"color": "terminal.ansiYellow",
				"icon": "folder",
				"children": [
					{
						"label": {
							"en": "Continuous distributions",
							"es": "Distribuciones continuas"
						},
						"color": "terminal.ansiYellow",
						"icon": "folder",
						"children": [
							{
								"label": {
									"en": "Continuous Generic distribution",
									"es": "Distribución genérica continua"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "genericDistrDefine",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Continuous Generic distribution definition...",
											"es": "Definición de distribución genérica continua..."
										}
									},
									{
										"id": "genericDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Continuous Generic quantiles...",
											"es": "Cuantiles genéricos continuos..."
										}
									},
									{
										"id": "genericProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Continuous Generic probabilities...",
											"es": "Probabilidades genéricas continuas acumuladas..."
										}
									},
									{
										"id": "genericDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot continuous Generic distribution...",
											"es": "Gráfica de la distribución genérica continua..."
										}
									},
									{
										"id": "genericDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Continuous Generic characteristics...",
											"es": "Características genéricas continuas..."
										}
									},
									{
										"id": "genericDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from Continuous Generic distribution...",
											"es": "Muestra de una distribución genérica continua..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Normal distribution",
									"es": "Distribución normal"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "normalDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Normal quantiles...",
											"es": "Cuantiles normales..."
										}
									},
									{
										"id": "normalProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Normal probabilities...",
											"es": "Probabilidades normales acumuladas..."
										}
									},
									{
										"id": "normalDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot normal distribution...",
											"es": "Gráfica de la distribución normal..."
										}
									},
									{
										"id": "normalDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Normal characteristics...",
											"es": "Características normales..."
										}
									},
									{
										"id": "normalDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from normal distribution...",
											"es": "Muestra de una distribución normal..."
										}
									}
								]
							},
							{
								"label": {
									"en": "t distribution",
									"es": "Distribución t"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "tDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "t quantiles...",
											"es": "Cuantiles t..."
										}
									},
									{
										"id": "tProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "t probabilities...",
											"es": "Probabilidades t acumuladas..."
										}
									},
									{
										"id": "tDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot t distribution...",
											"es": "Gráfica de la distribución t..."
										}
									},
									{
										"id": "tDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "t characteristics...",
											"es": "Características t..."
										}
									},
									{
										"id": "tDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from t distribution...",
											"es": "Muestra de una distribución t..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Chi-squared distribution",
									"es": "Distribución Chi-cuadrado"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "chisqDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Chi-squared quantiles...",
											"es": "Cuantiles Chi-cuadrado..."
										}
									},
									{
										"id": "chisqProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Chi-squared probabilities...",
											"es": "Probabilidades Chi-cuadrado acumuladas..."
										}
									},
									{
										"id": "chisqDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot chi-squared distribution...",
											"es": "Gráfica de la distribución Chi-cuadrado..."
										}
									},
									{
										"id": "chisqDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "ChiSquared characteristics...",
											"es": "Características Chi-cuadrado..."
										}
									},
									{
										"id": "chisqDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from chi-squared distribution...",
											"es": "Muestra de una distribución Chi-cuadrado..."
										}
									}
								]
							},
							{
								"label": {
									"en": "F distribution",
									"es": "Distribución F"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "FDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "F quantiles...",
											"es": "Cuantiles F..."
										}
									},
									{
										"id": "FProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "F probabilities...",
											"es": "Probabilidades F acumuladas..."
										}
									},
									{
										"id": "FDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot F distribution...",
											"es": "Gráfica de la distribución F..."
										}
									},
									{
										"id": "FDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "F characteristics...",
											"es": "Características F..."
										}
									},
									{
										"id": "FDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from F distribution...",
											"es": "Muestra de una distribución F..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Exponential distribution",
									"es": "Distribución exponencial"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "exponentialDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Exponential quantiles...",
											"es": "Cuantiles exponenciales..."
										}
									},
									{
										"id": "exponentialProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Exponential probabilities...",
											"es": "Probabilidades exponenciales acumuladas..."
										}
									},
									{
										"id": "exponentialDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot exponential distribution...",
											"es": "Gráfica de la distribución exponencial..."
										}
									},
									{
										"id": "exponentialDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Exponential characteristics...",
											"es": "Características exponenciales..."
										}
									},
									{
										"id": "exponentialDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from exponential distribution...",
											"es": "Muestra de una distribución exponencial..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Uniform distribution",
									"es": "Distribución uniforme"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "uniformDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Uniform quantiles...",
											"es": "Cuantiles uniformes..."
										}
									},
									{
										"id": "uniformProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Uniform probabilities...",
											"es": "Probabilidades uniformes acumuladas..."
										}
									},
									{
										"id": "uniformDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot uniform distribution...",
											"es": "Gráfica de la distribución uniforme..."
										}
									},
									{
										"id": "uniformDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Uniform characteristics...",
											"es": "Características uniformes..."
										}
									},
									{
										"id": "uniformDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from uniform distribution...",
											"es": "Muestra de una distribución uniforme..."
										}
									}
								]
							}
						]
					},
					{
						"label": {
							"en": "Discrete distributions",
							"es": "Distribuciones discretas"
						},
						"color": "terminal.ansiYellow",
						"icon": "folder",
						"children": [
							{
								"label": {
									"en": "Discrete Generic distribution",
									"es": "Distribución genérica discreta"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "DgenericDistrDefine",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Discrete Generic distribution definition...",
											"es": "Definición de distribución genérica discreta..."
										}
									},
									{
										"id": "DgenericDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Discrete Generic quantiles...",
											"es": "Cuantiles genéricos discretos..."
										}
									},
									{
										"id": "DgenericProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Discrete Generic tail probabilities...",
											"es": "Probabilidades genéricas discretas acumuladas..."
										}
									},
									{
										"id": "DgenericDistrMass",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Discrete Generic probabilities...",
											"es": "Probabilidades genéricas discretas..."
										}
									},
									{
										"id": "DgenericDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot discrete Generic distribution...",
											"es": "Gráfica de la distribución genérica discreta..."
										}
									},
									{
										"id": "DgenericDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Discrete Generic characteristics...",
											"es": "Características genéricas discretas..."
										}
									},
									{
										"id": "DgenericDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from Discrete Generic distribution...",
											"es": "Muestra de una distribución genérica discreta..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Binomial distribution",
									"es": "Distribución binomial"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "binomialDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Binomial quantiles...",
											"es": "Cuantiles binomiales..."
										}
									},
									{
										"id": "binomialProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Binomial tail probabilities...",
											"es": "Probabilidades binomiales acumuladas..."
										}
									},
									{
										"id": "binomialDistrMass",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Binomial probabilities...",
											"es": "Probabilidades binomiales..."
										}
									},
									{
										"id": "binomialDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot binomial distribution...",
											"es": "Gráfica de la distribución binomial..."
										}
									},
									{
										"id": "binomialDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Binomial characteristics...",
											"es": "Características binomiales..."
										}
									},
									{
										"id": "binomialDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from binomial distribution...",
											"es": "Muestra de una distribución binomial..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Poisson distribution",
									"es": "Distribución de Poisson"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "PoissonDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Poisson quantiles...",
											"es": "Cuantiles de Poisson..."
										}
									},
									{
										"id": "PoissonProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Poisson tail probabilities...",
											"es": "Probabilidades de Poisson acumuladas..."
										}
									},
									{
										"id": "PoissonDistrMass",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Poisson probabilities...",
											"es": "Probabilidades de Poisson..."
										}
									},
									{
										"id": "PoissonDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot Poisson distribution...",
											"es": "Gráfica de la distribución de Poisson..."
										}
									},
									{
										"id": "PoissonDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Poisson characteristics...",
											"es": "Características de Poisson..."
										}
									},
									{
										"id": "PoissonDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from Poisson distribution...",
											"es": "Muestra de una distribución de Poisson..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Geometric distribution",
									"es": "Distribución geométrica"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "geomDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Geometric quantiles...",
											"es": "Cuantiles geométricos..."
										}
									},
									{
										"id": "geomProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Geometric tail probabilities...",
											"es": "Probabilidades geométricas acumuladas..."
										}
									},
									{
										"id": "geomDistrMass",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Geometric probabilities...",
											"es": "Probabilidades geométricas..."
										}
									},
									{
										"id": "geomDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot geometric distribution...",
											"es": "Gráfica de la distribución geométrica..."
										}
									},
									{
										"id": "geomDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Geometric characteristics...",
											"es": "Características geométricas..."
										}
									},
									{
										"id": "geomDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from geometric distribution...",
											"es": "Muestra de una distribución geométrica..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Negative binomial distribution",
									"es": "Distribución binomial negativa"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "negbinomialDistrQuantiles",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Negative binomial quantiles...",
											"es": "Cuantiles binomiales negativos..."
										}
									},
									{
										"id": "negbinomialProbabilitiesInter",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Negative binomial tail probabilities...",
											"es": "Probabilidades binomiales negativas acumuladas..."
										}
									},
									{
										"id": "negbinomialDistrMass",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Negative binomial probabilities...",
											"es": "Probabilidades binomiales negativas..."
										}
									},
									{
										"id": "negbinomialDistrPlot",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Plot negative binomial distribution...",
											"es": "Gráfica de la distribución binomial negativa..."
										}
									},
									{
										"id": "negbinomialDistrCharac",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "NegativeBinomial characteristics...",
											"es": "Características binomiales negativas..."
										}
									},
									{
										"id": "negbinomialDistrSamples",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Sample from negative binomial distribution...",
											"es": "Muestra de una distribución binomial negativa..."
										}
									}
								]
							}
						]
					}
				]
			},
			{
				"label": {
					"en": "Statistical Inference",
					"es": "Inferencia Estadística"
				},
				"color": "terminal.ansiYellow",
				"icon": "folder",
				"children": [
					{
						"label": {
							"en": "Confidence Intervals",
							"es": "Intervalos de confianza"
						},
						"color": "terminal.ansiYellow",
						"icon": "folder",
						"children": [
							{
								"label": {
									"en": "Confidence intervals for a sample",
									"es": "Intervalos de confianza para una muestra"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "intervaloConfianzaMedia",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Confidence interval for the mean...",
											"es": "Intervalo de confianza para la media..."
										}
									},
									{
										"id": "intervaloConfianzaVarianza",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Confidence interval for the variance...",
											"es": "Intervalo de confianza para la varianza..."
										}
									},
									{
										"id": "intervaloConfianzaProporcion",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Confidence interval for a proportion...",
											"es": "Intervalo de confianza para una proporción..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Confidence intervals for two samples",
									"es": "Intervalos de confianza para dos muestras"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "intervaloConfianzaMediasIndependientes",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Confidence interval for the difference of independent means...",
											"es": "Intervalo de confianza para la diferencia de medias independientes..."
										}
									},
									{
										"id": "intervaloConfianzaMediasPareadas",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Confidence interval for mean paired difference...",
											"es": "Intervalo de confianza para la diferencia de medias de dos muestras pareadas..."
										}
									},
									{
										"id": "intervaloConfianza2Varianzas",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Confidence interval for the ratio of two variances...",
											"es": "Intervalo de confianza para cociente varianzas..."
										}
									},
									{
										"id": "intervaloConfianzaDiferenciaProporciones",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Confidence interval for difference of proportions...",
											"es": "Intervalo de confianza para diferencia de proporciones..."
										}
									}
								]
							}
						]
					},
					{
						"label": {
							"en": "Hypothesis Testing",
							"es": "Contrastes de hipótesis"
						},
						"color": "terminal.ansiYellow",
						"icon": "folder",
						"children": [
							{
								"label": {
									"en": "Hypothesis testing for a sample",
									"es": "Contrastes de hipótesis para una muestra"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "contrasteHipotesisMedia",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Hypothesis testing for the mean...",
											"es": "Contraste de hipótesis para la media..."
										}
									},
									{
										"id": "contrasteHipotesisVarianza",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Hypothesis testing for the variance...",
											"es": "Contraste de hipótesis para la varianza..."
										}
									},
									{
										"id": "contrastHipotesisProporcion",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Hypothesis testing for a proportion...",
											"es": "Contraste de hipótesis para una proporción..."
										}
									}
								]
							},
							{
								"label": {
									"en": "Hypothesis testing for two samples",
									"es": "Contrastes de hipótesis para dos muestras"
								},
								"color": "terminal.ansiYellow",
								"icon": "folder",
								"children": [
									{
										"id": "contrasteHipotesisMediasIndependientes",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Hypothesis testing for independent means...",
											"es": "Contraste de hipótesis para medias independientes..."
										}
									},
									{
										"id": "contrasteHipotesisMediasPareadas",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Hypothesis testing for paired means...",
											"es": "Contraste de hipótesis para medias pareadas..."
										}
									},
									{
										"id": "contrasteHipotesis2Varianzas",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Hypothesis testing for the ratio of two variances...",
											"es": "Contraste de hipótesis para cociente varianzas..."
										}
									},
									{
										"id": "contrasteHipotesisDiferenciaProporciones",
										"color": "terminal.ansiYellow",
										"icon": "circle-filled",
										"label": {
											"en": "Hypothesis testing for difference of proportions...",
											"es": "Contraste de hipótesis para diferencia de proporciones..."
										}
									}
								]
							}
						]
					}
				]
			}
		]
	},
	{
		"label": {
			"en": "Tools",
			"es": "Herramientas"
		},
		"color": "terminal.ansiMagenta",
		"icon": "tools",
		"children": [
			{
				"id": "loadPackages",
				"color": "terminal.ansiMagenta",
				"icon": "circle-filled",
				"label": {
					"en": "Load package(s)...",
					"es": "Cargar paquete(s)..."
				}
			},
			{
				"id": "loadPlugins",
				"color": "terminal.ansiMagenta",
				"icon": "circle-filled",
				"label": {
					"en": "Load Rcmdr plug-in(s)...",
					"es": "Cargar plugin(s) de Rcmdr..."
				}
			},
			{
				"id": "Options",
				"color": "terminal.ansiMagenta",
				"icon": "circle-filled",
				"label": {
					"en": "Options...",
					"es": "Opciones..."
				}
			},
			{
				"sep": true
			},
			{
				"id": "installPackages",
				"color": "terminal.ansiMagenta",
				"icon": "circle-filled",
				"label": {
					"en": "Install package(s)...",
					"es": "Instalar paquete(s)..."
				}
			},
			{
				"id": "updatePackages",
				"color": "terminal.ansiMagenta",
				"icon": "circle-filled",
				"label": {
					"en": "Update packages...",
					"es": "Actualizar paquetes..."
				}
			},
			{
				"id": "installLocalPackages",
				"color": "terminal.ansiMagenta",
				"icon": "circle-filled",
				"label": {
					"en": "Install package(s) from local files...",
					"es": "Instalar paquete(s) desde archivos locales..."
				}
			},
			{
				"id": "setCranMirror",
				"color": "terminal.ansiMagenta",
				"icon": "circle-filled",
				"label": {
					"en": "Set CRAN mirror...",
					"es": "Elegir mirror de CRAN..."
				}
			},
			{
				"id": "listInstalledPackages",
				"color": "terminal.ansiMagenta",
				"icon": "circle-filled",
				"label": {
					"en": "Installed packages...",
					"es": "Paquetes instalados..."
				}
			},
			{
				"id": "interruptR",
				"color": "terminal.ansiMagenta",
				"icon": "circle-filled",
				"label": {
					"en": "Interrupt R",
					"es": "Interrumpir R"
				}
			}
		]
	},
	{
		"label": {
			"en": "Help",
			"es": "Ayuda"
		},
		"color": "terminal.ansiBlue",
		"icon": "question",
		"children": [
			{
				"id": "helpCommander",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "Commander help",
					"es": "Ayuda de R Commander"
				}
			},
			{
				"id": "browseManual",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "Introduction to the R Commander",
					"es": "Introducción a R Commander"
				}
			},
			{
				"id": "browseEnglishManual",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "Introduction to the R Commander (English version)",
					"es": "Introduction to the R Commander (English version)"
				}
			},
			{
				"id": "browseRcmdrWebsite",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "R Commander website",
					"es": "Web de R Commander"
				}
			},
			{
				"id": "helpAboutCommander",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "About Rcmdr",
					"es": "Información sobre Rcmdr"
				}
			},
			{
				"id": "browseRcmdrHexSticker",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "R Commander hex sticker",
					"es": "R Commander hex sticker"
				}
			},
			{
				"sep": true
			},
			{
				"id": "helpDataSet",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "Help on active data set (if available)",
					"es": "Ayuda sobre el conjunto de datos activo (si es posible)"
				}
			},
			{
				"sep": true
			},
			{
				"id": "startHelp",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "Start R help system",
					"es": "Iniciar la ayuda de R"
				}
			},
			{
				"id": "browseRWebsite",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "R website",
					"es": "Web de R"
				}
			},
			{
				"id": "browseRMarkdown",
				"color": "terminal.ansiBlue",
				"icon": "circle-filled",
				"label": {
					"en": "Using R Markdown",
					"es": "Usando R Markdown"
				}
			}
		]
	}
]; };
  __modules["vendor/rcmdr/i18n/es.json"] = function(_req, module) { module.exports = {
	"    Specify:": "    Especificar:",
	"   Level of confidence:": "   Nivel de confianza:",
	"   OR": "   O",
	"  Assigned cluster label:": "  Etiqueta de grupo asignada:",
	"  Number of clusters:": "  Número de grupos:",
	" color ": " color ",
	" color: ": " color: ",
	" to ": " a ",
	"(none)": "(ninguna)",
	"2 (squares)": "2 (cuadrados)",
	"3 (cubes)   ": "3 (cubos)   ",
	"A value is required.": "Se necesita un valor.",
	"AIC": "AIC",
	"Above plot": "Encima del gráfico",
	"Accept": "Aceptar",
	"Active data set": "Conjunto de datos activo",
	"Active data set and model. Click to select the data set.": "Conjunto de datos y modelo activos. Pulsa para seleccionar el conjunto de datos.",
	"Active model": "Modelo activo",
	"Add principal components to data set": "Añadir componentes principales al conjunto de los datos",
	"Add to Data Set:": "Añadir al conjunto de datos:",
	"Add to data frame": "Añadir al conjunto de datos",
	"Additive regression": "Regresión aditiva",
	"Adjusted R-sq.": "R cuadrado ajustado",
	"Aggregate by\n(pick one or more)": "Agregar por\n (seleccione una o más)",
	"Aggregation Method": "Método de Agregación",
	"All variables need the same number of values.": "Todas las variables necesitan el mismo número de valores.",
	"Also install suggested packages": "Instalar también los paquetes sugeridos",
	"Alternative Hypothesis": "Hipótesis alternativa",
	"Alternative hypothesis": "Hipótesis alternativa",
	"Always run in the R terminal": "Ejecutar siempre en el terminal de R",
	"Always run in the arf Interactive panel": "Ejecutar siempre en el panel Interactive de arf",
	"Analyze correlation matrix": "Analizar la matriz de correlaciones",
	"Anderson-Darling": "Anderson-Darling",
	"Applied. The form stays open.": "Aplicado. El formulario sigue abierto.",
	"Apply": "Aplicar",
	"Arithmetic": "Aritmética",
	"Assign clusters to\nthe data set         ": "Asignar grupos\nal conjunto de datos         ",
	"Assignment variable: ": "Variable de asignación: ",
	"Assume equal variances?": "¿Suponer varianzas iguales?",
	"Automatic": "Automático",
	"Automatically": "Automáticamente",
	"Automatically draw key": "Mostrar leyenda",
	"Average Linkage": "Enlace media",
	"Axis Scaling": "Escala de los ejes",
	"Axis text size": "Tamaño del texto (ejes)",
	"Axis-labels text size": "Tamaño del texto (etiquetas de los ejes)",
	"B-spline\n": "B-spline\n",
	"BCa (adjusted percentile)": "BCa (percentil ajustado)",
	"BIC": "BIC",
	"Background Color": "Color de fondo",
	"Bandwidth": "Ancho de banda",
	"Bandwidth must be <auto> or a positive number": "El ancho de banda debe ser <auto> o un número positivo",
	"Bartlett's method": "Método de Bartlett",
	"Base (pick one)": "Base (Elegir una)",
	"Base variable (pick one)": "Variable Base (elegir una)",
	"Basic bootstrap": "Bootstrap básico",
	"Between-Subjects Factors (pick zero or more)": "Factores inter-sujetos (elija cero o más)",
	"Bi-plot of clusters": "Gráfica doble de grupos",
	"Bin": "Clase",
	"Bin Names": "Nombres de los segmentos",
	"Bin variable": "Agrupar la variable en intervalos",
	"Binning Method": "Método de segmentación",
	"Binomial trials": "Ensayos binomiales",
	"Black": "Negro",
	"Bonferroni p-values": "p-valores de Bonferroni",
	"Bootstrap Confidence Intervals for Coefficients": "Intervalo de Confianza Bootstrap para los Coeficientes",
	"Bottom left": "Izquierda abajo",
	"Bottom right": "Derecha abajo",
	"Box-Cox": "Box-Cox",
	"Box-Cox with negatives": "Box-Cox con negativos",
	"Boxplots": "Diagramas de caja",
	"Breaks": "Cortes",
	"Breaks algorithm:": "Algoritmo de cortes:",
	"Breaks number:": "Número de cortes:",
	"Breaks vector:": "Vector de cortes:",
	"Browse...": "Navegar...",
	"CRAN mirror (pick one)": "Mirror de CRAN (elige uno)",
	"Cancel": "Cancelar",
	"Case resampling": "Remuestreando casos",
	"Case statistics to plot": "Gráfico de estadísticas de caso",
	"Center": "Centro",
	"Central moment of order:": "Momento central de orden:",
	"Centroid Linkage": "Enlace de centroides",
	"Characteristics": "Características",
	"Chi-square": "Chi-cuadrado",
	"Chi-square goodness-of-fit test (for one variable only)": "Test Chi-cuadrado de bondad de ajuste (sólo para una variable)",
	"Chi-square test of independence": "Test de independencia Chi-cuadrado",
	"Clipboard": "Portapapeles",
	"Clustering Method": "Método de agrupación",
	"Clustering solution name:": "Nombre del resultado de agrupación:",
	"Coefficient of Variation": "Coeficiente de variación",
	"Coefficients (pick two)": "Coeficientes (selecciona dos)",
	"Color Selection": "Selección de Color",
	"Color the R code echoed in the terminal": "Colorear el código R que aparece en el terminal",
	"Column percentages": "Porcentajes por columnas",
	"Column variable": "Variable de columna",
	"Column variable (pick one)": "Variable de columna (elegir una)",
	"Comma [,]": "Coma [,]",
	"Commas [,]": "Comas [,]",
	"Complete Linkage": "Enlace completo",
	"Complete observations": "Observaciones completas",
	"Components of chi-square statistic": "Componentes del estadístico Chi-cuadrado",
	"Compute Percentages": "Calcular porcentajes",
	"Concentration levels: ": "Niveles de concentración: ",
	"Conditional": "Condicional",
	"Conditions '|' (pick zero or more)": "Condiciones '|' (elija alguna o ninguna)",
	"Confidence Interval by the Delta Method": "Intervalo de Confianza por el Método Delta",
	"Confidence Interval for a proportion": "Intervalo de Confianza para una proporción",
	"Confidence Interval for the mean difference of two independent samples with known variances": "Intervalo de Confianza para la diferencia de medias de dos muestras independientes con varianzas conocidas",
	"Confidence Interval for the mean difference of two independent samples with unknown and equal variances": "Intervalo de Confianza para la diferencia de medias de dos muestras independientes con varianzas desconocidas e iguales",
	"Confidence Interval for the mean difference of two independent samples with unknown and unequal variances": "Intervalo de Confianza para la diferencia de medias de dos muestras independientes con varianzas desconocidas y distintas",
	"Confidence Interval for the mean difference of two paired samples": "Intervalo de Confianza para la diferencia de medias de dos muestras pareadas",
	"Confidence Interval for the mean with known variance =": "Intervalo de Confianza para la media con varianza conocida =",
	"Confidence Interval for the mean with unknown variance": "Intervalo de Confianza para la media con varianza desconocida",
	"Confidence Interval for the ratio of two variances": "Intervalo de Confianza para cociente varianzas",
	"Confidence Interval for the variance with known mean =": "Intervalo de confianza para la varianza con media conocida =",
	"Confidence Interval for the variance with unknown mean": "Intervalo de Confianza para la varianza con media desconocida",
	"Confidence Intervals for Individual Coefficients": "Intervalos de confianza para coeficientes individuales",
	"Confidence Level": "Nivel de confianza",
	"Confidence Level: ": "Nivel de confianza: ",
	"Confidence Level:  ": "Nivel de confianza:  ",
	"Confidence interval for difference of proportions": "Intervalo de confianza para diferencia de proporciones",
	"Confidence intervals": "Intervalos de confianza",
	"Confidence level": "Nivel de confianza",
	"Confidence level:": "Nivel de confianza:",
	"Connect profiles of means": "Conectar perfiles de medias",
	"Contrast {0}: one number per level": "Contraste {0}: un número por nivel",
	"Contrasts": "Contrastes",
	"Control variable(s) (pick one or more)": "Variable(s) de control (elegir una o más)",
	"Convert character data to factors": "Convertir variables de carácter en factores",
	"Convert character variables to factors": "Convertir variables de carácter en factores",
	"Convert dates to R format": "Convertir fechas al formato R",
	"Convert selected variables to: ": "Convertir las variables seleccionadas en: ",
	"Convert variable names to lower case": "Convertir nombres de variables a minúsculas",
	"Cook's distances": "Distancias de Cook",
	"Correlated": "Correlado",
	"Correlation": "Correlación",
	"Correlation < 0": "Correlación < 0",
	"Correlation > 0": "Correlación > 0",
	"Count variable": "Variable conteo",
	"Covariance": "Covarianza",
	"Cramer-von Mises": "Cramer-von Mises",
	"Criterion": "Criterio",
	"Criterion for Model Plot": "Criterio para la gráfica del modelo",
	"Current value (pick one)": "Valor corriente (elegir uno)",
	"Current variables (double-click to expression)": "Variables actuales (doble clic para enviar a la expresión)",
	"Cut-point (median by default):": "Punto de corte (mediana por defecto):",
	"Cut-point must be numeric or NULL": "El punto de corte debe ser numérico o nulo",
	"Data set": "Conjunto de datos",
	"Data set (Double-click to select)": "Conjunto de datos (doble clic para seleccionar)",
	"Datasets in file (pick one)": "Conjuntos de datos en fichero (seleccione uno)",
	"Decimal-Point Character": "Carácter decimal",
	"Decreasing": "Decreciente",
	"Default": "Por defecto",
	"Definition": "Definición",
	"Deflator (pick one)": "Deflactor (elegir uno)",
	"Degrees of freedom": "Grados de libertad",
	"Denominator degrees of freedom": "Grados de libertad del denominador",
	"Denominator df = ": "gl del denominador = ",
	"Densities": "Densidades",
	"Density function": "Función de Densidad",
	"Density plots": "Gráficas de densidad",
	"Difference < 0": "Diferencia < 0",
	"Difference > 0": "Diferencia > 0",
	"Difference between population means != mu0_1-mu0_2": "Diferencia de medias poblacionales != mu0_1 - mu0_2",
	"Difference between population means < mu0_1-mu0_2": "Diferencia de medias poblacionales < mu0_1 - mu0_2",
	"Difference between population means > mu0_1-mu0_2": "Diferencia de medias poblacionales > mu0_1 - mu0_2",
	"Different panels for different y ~ x combinations": "Paneles diferentes para diferentes combinaciones y ~ x",
	"Direction": "Dirección",
	"Direction of Merge": "Dirección de la fusión",
	"Distance Measure": "Medida de la distancia",
	"Distribution": "Distribución",
	"Distribution (pick one)": "Distribución (elegir una)",
	"Distribution function": "Función de distribución",
	"Divided (stacked)": "Dividido (apilado)",
	"Do not identify": "No identificar",
	"Download folder": "Carpeta de descargas",
	"Drag the right mouse button to identify points,\nclick the right button to exit.": "Arrastra con el botón derecho del ratón para identificar puntos,\nhaz clic con el botón derecho para terminar.",
	"Encapsulated Postscript": "Postscript encapsulado",
	"Enter Contrast Coefficients": "Introducir los coeficientes del contraste",
	"Enter a color name or a hex code.": "Introduce un nombre de color de R o un código hexadecimal.",
	"Enter a colour, e.g. #DF536B or red": "Escribe un color, p. ej. #DF536B o red",
	"Enter a folder.": "Introduce una carpeta.",
	"Enter a number or leave blank.": "Introduce un número o déjalo en blanco.",
	"Enter a number.": "Escribe un número.",
	"Enter a valid R name (letters, digits, . and _; not starting with a digit).": "Introduce un nombre válido de R (letras, dígitos, . y _; sin empezar por un dígito).",
	"Enter a valid R name.": "Escribe un nombre de R válido.",
	"Enter a whole number or <auto>": "Introduce un número entero o <auto>",
	"Enter a whole number or leave blank.": "Escribe un número entero o déjalo en blanco.",
	"Enter a whole number.": "Introduce un número entero.",
	"Enter counts:": "Introducir las frecuencias:",
	"Enter hypothesis matrix and right-hand side vector:": "Introducir la matriz de hipótesis y el vector del lado derecho:",
	"Enter name for data set:": "Introducir el nombre del conjunto de datos:",
	"Enter name for data set:  ": "Introducir el nombre del conjunto de datos:  ",
	"Enter name for model:": "Introducir un nombre para el modelo:",
	"Enter name for model: ": "Nombre del modelo: ",
	"Enter name for the distribution": "Introducir un nombre para la distribución",
	"Enter name of data set: ": "Introducir el nombre del conjunto de datos: ",
	"Enter name of data set:  ": "Introducir el nombre del conjunto de datos:  ",
	"Enter names separated by commas.": "Introduce nombres separados por comas.",
	"Enter numbers separated by commas.": "Introduce números separados por comas.",
	"Enter recode directives": "Introducir directrices de recodificación",
	"Enter {0} numbers separated by commas.": "Introduce {0} números separados por comas.",
	"Enter {0} numbers.": "Escribe {0} números.",
	"Epanechnikov": "Epanechnikov",
	"Equal-count bins": "Segmentos de igual cantidad",
	"Equal-width bins": "Segmentos equidistantes",
	"Error Bars": "Barras de error",
	"Estimation Criterion": "Criterio de Estimación",
	"Euclidean": "Euclídea",
	"Exact": "Exacto",
	"Exact binomial": "Binomial exacto",
	"Expectation": "Esperanza",
	"Explanatory variables": "Variables explicativas",
	"Explanatory variables (pick one or more)": "Variables explicativas (elegir una o más)",
	"Explanatory variables (pick two)": "Variables explicativas (elegir dos)",
	"Expression to compute": "Expresión a calcular",
	"Expression to evaluate; use parameter names:": "Expresión a evaluar; use nombres paramétricos:",
	"Factor (pick one or more)": "Factor (elegir una o más)",
	"Factor (pick one)": "Factor (elegir uno)",
	"Factor Correlations": "Correlaciones de los factores",
	"Factor Levels": "Niveles del factor",
	"Factor Rotation": "Rotación de los factores",
	"Factor Scores": "Puntuaciones factoriales",
	"Factor variances set to 1": "Varianza del factor establecida a 1",
	"Factors (pick one or more)": "Factores (elegir uno o más)",
	"Factors (pick one or two)": "Factores (elegir uno o dos)",
	"Factors (pick zero or more)": "Factores (elija un número mayor o igual a cero)",
	"Factors(s) to drop levels (pick one or more)": "Factor(es) con niveles a descartar (elegir uno o más)",
	"Family (double-click to select)": "Familia (doble clic para seleccionar)",
	"Field Separator": "Separador de campos",
	"First Data Set (pick one)": "Primer conjuntos de datos (seleccionar uno)",
	"First column contains row names": "La primera columna contiene los nombres de las filas",
	"First loading on each factor set to 1": "Primera carga de cada factor establecida a 1",
	"First model (pick one)": "Primer modelo (elegir uno)",
	"First principal component": "Primer componente principal",
	"First variable (pick one)": "Primera variable (elegir una)",
	"Fisher": "Fisher",
	"Fisher's exact test": "Test exacto de Fisher",
	"Fit Indices": "Índices de ajuste",
	"Fitted values": "Valores ajustados",
	"Fixed notation disabled.": "Notación fija desactivada.",
	"Fixed notation enabled (0.00002789 instead of 2.789e-05).": "Notación fija activada (0.00002789 en vez de 2.789e-05).",
	"Fixed notation: {0}": "Notación fija: {0}",
	"Fixed-height outputs that scroll, instead of full-height tables": "Salidas de altura fija con desplazamiento, en vez de tablas a toda altura",
	"Follow the R extension (selected Interactive session, else the R terminal)": "Lo que use la extensión de R (sesión Interactive elegida, si no el terminal)",
	"Free": "Libres",
	"Frequency": "Frecuencia",
	"Frequency Counts": "Recuentos de frecuencias",
	"Frequency counts": "Recuentos de frecuencias",
	"Frequency table": "Tabla de frecuencia",
	"From": "Desde",
	"From (>)": "Desde (>)",
	"From color palette": "Desde la paleta de colores",
	"From:": "Desde:",
	"Gaussian": "Gausiano",
	"Geometric": "Geométrica",
	"Goodness-of-Fit Test": "Test de bondad de ajuste",
	"Graph title": "Título del gráfico",
	"Graphics File Type": "Formato de gráfico",
	"Group (pick one)": "Grupo (elegir uno)",
	"Group 1": "Grupo 1",
	"Group 2": "Grupo 2",
	"Groups": "Grupos",
	"Groups 'groups=' (pick zero or more)": "Grupos 'groups=' (elija alguno o ninguno)",
	"Groups (pick one)": "Grupos (elegir uno)",
	"Harmonic": "Harmónica",
	"Hat-values": "Valores hat",
	"Height": "Alto",
	"Helmert contrasts": "Contrastes de Helmert",
	"Histograms": "Histogramas",
	"Hypothesis Test": "Test de hipótesis",
	"Hypothesis Testing for a proportion": "Contraste de Hipótesis para una proporción",
	"Hypothesis Testing for the mean difference of two independent samples with known variances": "Contraste de Hipótesis para la diferencia de medias de dos muestras independientes con varianzas conocidas",
	"Hypothesis Testing for the mean difference of two independent samples with unknown and equal variances": "Contraste de Hipótesis para la diferencia de medias de dos muestras independientes con varianzas desconocidas e iguales",
	"Hypothesis Testing for the mean difference of two independent samples with unknown and unequal variances": "Contraste de Hipótesis para la diferencia de medias de dos muestras independientes con varianzas desconocidas y distintas",
	"Hypothesis Testing for the mean difference of two paired samples": "Contraste de Hipótesis para la diferencia de medias de dos muestras pareadas",
	"Hypothesis Testing for the mean with known variance =": "Contraste de Hipótesis para la media con varianza conocida =",
	"Hypothesis Testing for the mean with unknown variance": "Contraste de Hipótesis para la media con varianza desconocida",
	"Hypothesis Testing for the variance with known mean =": "Contraste de Hipótesis para la varianza con media conocida =",
	"Hypothesis Testing for the variance with unknown mean": "Contraste de Hipótesis para la varianza con media desconocida",
	"Hypothesis Tests": "Test de hipótesis",
	"Hypothesis testing for difference of proportions": "Contraste de hipótesis para diferencia de proporciones",
	"Hypothesis testing for the ratio of two variances": "Contraste de hipótesis para cociente varianzas",
	"Identical": "Idénticos",
	"Identify Outliers": "Identificar atípicos",
	"Identify Points": "Identificar Observaciones",
	"Identifying Constraints": "Identificando restricciones",
	"Include all variables": "Incluir todas las variables",
	"Include in Segment Labels": "Incluir en etiquetas de segmento",
	"Increasing": "Creciente",
	"Index variable (pick one)": "Variable índice (elegir una)",
	"Indices or names of row(s) to remove": "Índices o nombres de la(s) fila(s) a borrar",
	"Indices or names of row(s) to select": "Índices o nombres de la(s) fila(s) a seleccionar",
	"Insert the code of menu commands in the script, or only run it": "Insertar el código de los menús en el script, o solo ejecutarlo",
	"Interactively with mouse": "Interactivamente con el ratón",
	"Internet URL": "Dirección URL",
	"Interquartile Range": "Rango Intercuartílico",
	"Interquartile range": "Rango intercuartílico",
	"Interval": "Intervalo",
	"Interval type": "Tipo de intervalo",
	"Jitter": "Desplazar aleatoriamente",
	"Jitter x-variable": "Desplazar aleatoriamente la variable x",
	"Jitter y-variable": "Desplazar aleatoriamente la variable y",
	"Keep the downloaded files in a permanent folder (reused next time; R deletes its own temporary one)": "Conservar los archivos descargados en una carpeta permanente (se reutilizan la próxima vez; R borra su carpeta temporal)",
	"Kendall's tau": "Coeficiente tau de Kendall",
	"Known": "Conocida",
	"Kurtosis": "Apuntamiento",
	"Laspeyres": "Laspeyres",
	"Leafs Digit:  ": "Dígito de las hojas:  ",
	"Least-squares line": "Línea de mínimos cuadrados",
	"Least-squares lines": "Líneas de mínimos cuadrados",
	"Left": "Izquierda",
	"Left-hand side": "Lado izquierdo",
	"Left-hand side of model empty.": "El lado izquierdo del modelo está vacío.",
	"Left-sided": "Unilateral por la izquierda",
	"Legend Position": "Posición de la leyenda",
	"Level Names": "Nombres de niveles",
	"Level Names for": "Nombres de niveles para",
	"Level name": "Nombre del nivel",
	"Level names must be unique.": "Los nombres de niveles deben ser únicos.",
	"Levels": "Niveles",
	"Likelihood-ratio statistic": "Estadístico de razón de verosimilitudes",
	"Lilliefors (Kolmogorov-Smirnov)": "Lilliefors (Kolmogorov-Smirnov)",
	"Linear least-squares": "Mínimos cuadrados lineales",
	"Lines": "Líneas",
	"Lines with confidence bands": "Líneas con bandas de confianza",
	"Link function": "Función de enlace",
	"Local file system": "Sistema de archivo local",
	"Location": "Parámetro de localización",
	"Location of Data File": "Localización del archivo de datos",
	"Log x-axis": "Log eje-x",
	"Log y-axis": "Log eje-y",
	"Long output lines in the arf panel will not wrap.": "Las líneas largas de la salida del panel de arf no se ajustarán.",
	"Long output lines in the arf panel will wrap.": "Las líneas largas de la salida del panel de arf se ajustarán.",
	"Long outputs in the arf panel now scroll.": "Las salidas largas del panel de arf ahora se desplazan.",
	"Long outputs in the arf panel now take their full height.": "Las salidas largas del panel de arf ahora ocupan toda su altura.",
	"Lower bound": "Límite inferior",
	"Lower tail": "Cola izquierda",
	"Make (each) new variable a factor": "Convertir cada nueva variable en factor",
	"Make ordered factor": "Factor de tipo ordenado",
	"Make the wide data set active": "Activar el conjunto de datos ancho",
	"Mallows Cp": "Cp de Mallows",
	"Manhattan (City Block)": "Manhattan (manzanas en ciudad)",
	"Marginal boxplots": "Cajas de dispersión marginales",
	"Mark by groups": "Marcar por grupos",
	"Matrix to Analyze": "Matriz a analizar",
	"Maximum": "Máximo",
	"Maximum iterations:": "Iteraciones máximas:",
	"Maximum likelihood": "Máxima verosimilitud",
	"Maximum likelihood (ML)": "Máxima verosimilitud (ML)",
	"Maximum size:": "Tamaño máximo:",
	"McQuitty's Method": "Método de McQuitty",
	"Mean": "Media",
	"Mean (log scale)": "Media (escala logarítmica)",
	"Median": "Mediana",
	"Median Linkage": "Enlace de medianas",
	"Menu": "Menú",
	"Menu commands will be pasted into the script and run.": "Los comandos de los menús se pegarán en el script y se ejecutarán.",
	"Menu commands will only run, without pasting into the script.": "Los comandos de los menús solo se ejecutarán, sin pegarse en el script.",
	"Merge columns": "Fusionar columnas",
	"Merge only common\nrows or columns": "Fusión únicamente de\nfilas o columnas comunes",
	"Merge rows": "Fusión de filas",
	"Method": "Método",
	"Minimum": "Mínimo",
	"Missing data indicator:": "Indicador de datos ausentes:",
	"Missing values:  ": "Valores ausentes:  ",
	"Mode": "Moda",
	"Model": "Modelo",
	"Model Formula": "Fórmula del modelo",
	"Models do not have the same family.": "Los modelos no son del mismo tipo.",
	"Moment of order:": "Momento de orden:",
	"Moments": "Momentos",
	"Multiply bandwidth by": "Multiplicar el ancho de banda por",
	"Multivariate": "Multivariante",
	"Multivariate Test Statistic": "Test estadístico multivariante",
	"Name": "Nombre",
	"Name for Column Variable (optional): ": "Nombre para la Variable Columna (opcional): ",
	"Name for Row Variable (optional): ": "Nombre para la Variable  Fila (Opcional): ",
	"Name for aggregated data set:  ": "Nombre del conjunto de datos agregados:  ",
	"Name for factor": "Nombre para el factor",
	"Name for factor:": "Nombre del factor:",
	"Name for long data set: ": "Nombre del conjunto de datos largo: ",
	"Name for merged data set:  ": "Nombre del conjunto de datos fusionado:  ",
	"Name for new data set": "Nombre del nuevo conjunto de datos",
	"Name for stacked data set:": "Nombre del conjunto de datos apilados:",
	"Name for the within-subjects column factor: ": "Nombres para los factores columna intra-sujetos: ",
	"Name for the within-subjects factor: ": "Nombre del factor intra sujetos: ",
	"Name for the within-subjects row factor: ": "Nombres para los factores fila intra-sujetos: ",
	"Name for variable:": "Nombre de la variable:",
	"Name for wide data set: ": "Nombre para un conjunto de datos ancho: ",
	"Name of the data set in the R session": "Nombre del conjunto de datos en la sesión de R",
	"Name of the model in the R session": "Nombre del modelo en la sesión de R",
	"Natural breaks\n(from K-means clustering)": "Segmentos naturales\n(mediante agrupación por K-medias)",
	"Neither": "Ninguna",
	"New base (pick one)": "Nueva base (Elegir una)",
	"New name": "Nombre nuevo",
	"New name for {0}": "Nuevo nombre para {0}",
	"New order": "Nuevo orden",
	"New value (NA for missing)": "Nuevo valor (NA para un dato faltante)",
	"New variable name": "Nombre de la nueva variable",
	"New variable name or prefix for multiple recodes: ": "Nuevo nombre o prefijo para variables múltiples recodificadas: ",
	"New variable name or prefix for multiple variables:  ": "Nuevo nombre o prefijo para variables múltiples:  ",
	"No": "No",
	"No Transformation": "Sin transformación",
	"No error bars": "Sin barras de errores",
	"No matching menu items.": "No hay opciones de menú que coincidan.",
	"No packages found.": "No se encontraron paquetes.",
	"No percentages": "Sin porcentajes",
	"No. attempts": "Nº intentos",
	"No. failures": "Nº fracasos",
	"No. successes": "Nº éxitos",
	"Nominal": "Nominal",
	"Nominal variables": "Variables nominales",
	"None": "Ninguno",
	"Normal": "Normal",
	"Normal QQ plots": "Gráficas QQ normales",
	"Normal approximation": "Aproximación normal",
	"Normal approximation with\ncontinuity correction": "Aproximación normal con\ncorrección para la continuidad",
	"Normal theory": "Normal teórica",
	"Normality Test": "Test de Normalidad",
	"Not a valid R name: {0}": "No es un nombre válido de R: {0}",
	"Nothing (empty)": "Nada (vacío)",
	"Nothing to choose from: {0}": "No hay nada que elegir: {0}",
	"Null hypothesis: mu =": "Hipótesis nula: mu =",
	"Null hypothesis: mu = ": "Hipótesis nula: mu = ",
	"Null hypothesis: mu_1 - mu_2 =": "Hipótesis nula: mu_1 - mu_2 =",
	"Null hypothesis: mu_1 - mu_2 = ": "Hipótesis nula: mu_1 - mu_2 = ",
	"Null hypothesis: p =": "Hipótesis nula: p =",
	"Null hypothesis: p = ": "Hipótesis nula: p = ",
	"Null hypothesis: p_1 - p_2 = ": "Hipótesis nula: p_1 - p_2 = ",
	"Null hypothesis: sigma^2 = ": "Hipótesis nula: sigma^2 = ",
	"Null hypothesis: sigma^2_1/sigma^2_2 = ": "Hipótesis nula: sigma^2_1/sigma^2_2 = ",
	"Number of Columns:": "Número de columnas:",
	"Number of Components": "Número de componentes",
	"Number of Factors": "Número de factores",
	"Number of Rows:": "Número de filas:",
	"Number of automatic rotations  ": "Número de rotaciones automáticas  ",
	"Number of best models\nof each size:": "Número de mejores modelos\nde cada tamaño:",
	"Number of bins\nfor Pearson chi-square": "El número de divisiones\npara chi cuadrado de Pearson",
	"Number of bins:": "Número de clases:",
	"Number of bins: ": "Número de intervalos: ",
	"Number of bootstrap samples:": "Número de muestras bootstrap:",
	"Number of clusters:": "Número de grupos:",
	"Number of components to retain:": "Número de componentes a retener:",
	"Number of factors to extract:": "Número de factores a extraer:",
	"Number of observations (columns) ": "Número de observaciones (columnas) ",
	"Number of points to identify  ": "Número de puntos a identificar  ",
	"Number of points to identify  \nin each panel and group ": "Número de puntos a identificar \nen cada panel y grupo ",
	"Number of samples (rows) ": "Número de muestras (filas) ",
	"Number of starting seeds:": "Número de semillas iniciales:",
	"Numbers": "Números",
	"Numerator degrees of freedom": "Grados de libertad del numerador",
	"Numerator df = ": "gl del numerador = ",
	"Numeric": "Numérico",
	"Numeric value": "Valor numérico",
	"Numeric variables": "Variables numéricas",
	"OR": "O",
	"Observation indices": "Índices de las observaciones",
	"Observations to Use": "Observaciones a usar",
	"Old Name": "Nombre antiguo",
	"Old levels": "Niveles antiguos",
	"Old name": "Nombre antiguo",
	"On Diagonal": "En la diagonal",
	"One Repeated-Measures Factor": "Un factor con medidas repetidas",
	"One-dimensional scatterplots": "Gráficas de dispersión unidimensional",
	"Operators (click to formula):  ": "Operadores (pulse para formular):  ",
	"Optionally specify regions under the density function by": "Opcionalmente especifique las regiones bajo la función de densidad por",
	"Options": "Opciones",
	"Order": "Orden",
	"Ordered probit": "Probit ordenado",
	"Ordinal": "Ordinal",
	"Ordinal variables": "Variables ordinales",
	"Orthogonal": "Ortogonal",
	"Other": "Otro",
	"Other (specify)": "Otro (especificar)",
	"Other (specify)  ": "Otro (especificar)  ",
	"Other Options": "Otras opciones",
	"Other levels": "Otros niveles",
	"Other package names (comma-separated)": "Otros nombres de paquetes (separados por comas)",
	"Other variables": "Otras variables",
	"Other:": "Otro:",
	"PDF": "PDF",
	"Paasche": "Paasche",
	"Package (Double-click to select)": "Paquete (doble clic para seleccionar)",
	"Package name": "Nombre del paquete",
	"Packages (pick one or more)": "Paquetes (elegir uno o más)",
	"Packages on CRAN (pick one or more)": "Paquetes de CRAN (elige uno o más)",
	"Packages with a newer version (pick the ones to update)": "Paquetes con una versión más nueva (elige los que actualizar)",
	"Pairwise comparisons of means": "Comparaciones dos a dos de las medias",
	"Pairwise p-values": "p-valores pareados",
	"Pairwise-complete observations": "Parejas de casos completos",
	"Parallel regression surfaces": "Superficies de regresión paralelas",
	"Parameters: ": "Parámetros: ",
	"Partial": "Parcial",
	"Partial ignoring marginality (\"Type III\")": "Parcial, cada efecto depende de cualquier otro que no lo contenga (\"Tipo III\")",
	"Partial obeying marginality (\"Type II\")": "Parcial, cada efecto depende de los efectos no contenidos en él (\"Tipo II\")",
	"Parts Per Stem": "Partes por tallo",
	"Paste menu code into script: {0}": "Pegar el código de los menús en el script: {0}",
	"Pearson chi-square": "Chi cuadrado de Pearson",
	"Pearson product-moment": "Coeficiente de Pearson",
	"Percentages": "Porcentajes",
	"Percentages for Group Bars": "Porcentajes para Barras Agrupadas",
	"Percentages of total": "Porcentajes totales",
	"Percentile": "Percentile",
	"Period [.]": "Punto [.]",
	"Pick at least {0}.": "Elige al menos {0}.",
	"Pick at most {0}.": "Elige como máximo {0}.",
	"Plot 50% concentration ellipsoid": "Dibujar elipsoide que contiene el 50% de los datos",
	"Plot All High-Order Effects?": "Dibujar todos los efectos de orden alto?",
	"Plot Dendrogram  ": "Dibujar dendrograma  ",
	"Plot Options": "Opciones gráfica",
	"Plot Type (one or both)": "Tipo de Gráfico (uno o ambos)",
	"Plot all predictor effects?": "Dibujar todos los efectos del predictor?",
	"Plot back-to-back by": "Dibujar lado a lado por",
	"Plot bootstrap samples": "Dibujar muestras bootstrap",
	"Plot by groups": "Gráfica por grupos",
	"Plot concentration ellipse(s)": "Dibujar elipsoide de concentración",
	"Plot density function": "Gráfica de la función de densidad",
	"Plot distribution function": "Gráfica de la función de distribución",
	"Plot lines by group": "Dibujar líneas por grupos",
	"Plot partial residuals": "Dibujar residuos parciales",
	"Plot probability mass function": "Gráfica de la función de probabilidad",
	"Plot region": "Dibujar la región",
	"Plot response means by factors": "Dibujar respuestas medias por factor",
	"Plotting characters": "Dibujar los caracteres",
	"Plug-ins (pick one or more)": "Plugins (elige uno o más)",
	"Point size": "Tamaño del punto",
	"Points": "Puntos",
	"Polynomial contrasts": "Contrastes polinómicos",
	"Population difference is greater than": "Diferencia poblacional es mayor que",
	"Population difference is less than": "Diferencia poblacional es menor que",
	"Population difference is not equal to": "Diferencia poblacional no es igual a",
	"Population mean != mu0": "Media poblacional != mu0",
	"Population mean < mu0": "Media poblacional < mu0",
	"Population mean > mu0": "Media poblacional > mu0",
	"Population mean difference != mu0_1-mu0_2": "Diferencia de medias poblacionales != mu0_1 - mu0_2",
	"Population mean difference < mu0_1-mu0_2": "Diferencia de medias poblacionales < mu0_1 - mu0_2",
	"Population mean difference > mu0_1-mu0_2": "Diferencia de medias poblacionales > mu0_1 - mu0_2",
	"Population mean is greater than": "Media poblacional es mayor que",
	"Population mean is less than": "Media poblacional es menor que",
	"Population mean is not equal to": "Media poblacional no es igual a",
	"Population proportion != p0": "Proporción de la población != p0",
	"Population proportion < p0": "Proporción de la población < p0",
	"Population proportion > p0": "Proporción de la población > p0",
	"Population proportion difference != p0_1 - p0_2": "Diferencia de proporciones poblacionales != p0_1 - p0_2",
	"Population proportion difference < p0_1 - p0_2": "Diferencia de proporciones poblacionales < p0_1 - p0_2",
	"Population proportion difference > p0_1 - p0_2": "Diferencia de proporciones poblacionales > p0_1 - p0_2",
	"Population proportion is greater than": "Proporción poblacional es mayor que",
	"Population proportion is less than": "Proporción poblacional es menor que",
	"Population proportion is not equal to": "Proporción poblacional no es igual a",
	"Population variance != sigma^2_0": "Varianza poblacional != sigma^2_0",
	"Population variance < sigma^2_0": "Varianza poblacional < sigma^2_0",
	"Population variance > sigma^2_0": "Varianza poblacional > sigma^2_0",
	"Population variance is greater than": "Varianza poblacional es mayor que",
	"Population variance is less than": "Varianza poblacional es menor que",
	"Population variance is not equal to": "Varianza poblacional no es igual a",
	"Position of Legend": "Posición de la leyenda",
	"Postscript": "Postscript",
	"Powers": "Potencias",
	"Powers to Include": "Potencias a incluir",
	"Predictors (pick one or more)": "Predictores (elegir uno o más)",
	"Price variable (pick one)": "Variable Precio (elegir una)",
	"Print 0.00002789 instead of 2.789e-05": "Imprimir 0.00002789 en vez de 2.789e-05",
	"Print cluster summary": "Imprimir resumen del grupo",
	"Print expected frequencies": "Imprimir las frecuencias esperadas",
	"Print means and standard deviations by factors": "Imprimir medias y desviaciones típicas por factores",
	"Probabilities": "Probabilidades",
	"Probabilities must be non-negative.": "Las probabilidades no pueden ser negativas.",
	"Probabilities:": "Probabilidades:",
	"Probability mass function": "Función de masa de probabilidad",
	"Probability of success": "Probabilidad de éxito",
	"Product variable (pick one)": "Variable Producto (elegir una)",
	"Promax": "Promax",
	"Proportion for the level (pick one)": "Proporción para el nivel (elegir uno)",
	"Proportional-odds logit": "Impares proporcionales logit",
	"Quadratic least-squares": "Mínimos cuadrados cuadráticos",
	"Quantile:": "Cuantil:",
	"Quantiles:": "Cuantiles:",
	"Quantity variable (pick one)": "Variable cantidad (elegir una)",
	"Quotes around character values": "Entrecomillar valores tipo carácter",
	"R code now runs in the {0}.": "El código R ahora se ejecuta en {0}.",
	"R did not answer. Open an R terminal and make sure it is idle; names will be typed by hand.": "R no respondió. Abre un terminal de R y comprueba que esté libre; los nombres se escribirán a mano.",
	"R did not answer; type variable names separated by commas": "R no respondió; escribe los nombres de las variables separados por comas",
	"R-squared": "R cuadrado",
	"Ranges": "Rangos",
	"Ranges midpoints": "Puntos medios de los rangos",
	"Rate": "Parámetro de la exponencial",
	"Ratio < 1": "Cociente < 1",
	"Ratio > 1": "Cociente > 1",
	"Ratio of population variances != sigma^2_1/sigma^2_2": "Cociente de varianzas poblacionales != sigma^2_1/sigma^2_2",
	"Ratio of population variances < sigma^2_1/sigma^2_2": "Cociente de varianzas poblacionales < sigma^2_1/sigma^2_2",
	"Ratio of population variances > sigma^2_1/sigma^2_2": "Cociente de varianzas poblacionales > sigma^2_1/sigma^2_2",
	"Ratio of population variances is greater than ": "Cociente de varianzas poblacionales es mayor que ",
	"Ratio of population variances is less than ": "Cociente de varianzas poblacionales es menor que ",
	"Ratio of population variances is not equal to ": "Cociente de varianzas poblacionales no es igual a ",
	"Region 1: from ": "Región 1: desde ",
	"Region 2: from ": "Región 2: desde ",
	"Regions to Fill (specify one or two, or leave blank)": "Regiones a Rellenar (especifique una o dos, o deje en blanco)",
	"Regression method": "Método de regresión",
	"Reinstall packages that are already installed": "Reinstalar los paquetes que ya están instalados",
	"Reorder Levels": "Reordenar los niveles",
	"Reorder Levels for": "Reordenar niveles de",
	"Repeated stem digits": "Dígitos repetidos de los tallos",
	"Repeated-Measures Means": "Medias de medidas repetidas",
	"Repeated-Measures Variables (pick two or more)": "Variables de medidas repetidas (elegir dos o más)",
	"Resampling Method": "Método de remuestreo",
	"Reset": "Reiniciar",
	"Residual resampling": "Remuestreando residuos",
	"Residuals": "Residuos",
	"Resolution": "Resolución",
	"Response Variable (pick one)": "Variable explicada (elegir una)",
	"Response name: ": "Nombre de la respuesta: ",
	"Response variable (pick one)": "Variable explicada (elegir una)",
	"Response variable: ": "Variable explicada: ",
	"Response variables (pick one or more)": "Variables explicadas (elegir una o más)",
	"Restricted maximum likelihood (REML)": "Máxima verosimilitud restringida (REML)",
	"Reverse negative leaves": "Invertir hojas negativas",
	"Right": "Derecha",
	"Right-hand side of model empty.": "El lado derecho del modelo está vacío.",
	"Right-sided": "Unilateral por la derecha",
	"Robust standard errors": "Errores típicos robustos",
	"Row": "Fila",
	"Row names in first column of spreadsheet": "Nombres de las filas en la primera columna de la hoja de cálculo",
	"Row number": "Número de fila",
	"Row percentages": "Porcentajes por filas",
	"Row variable": "Variable de fila",
	"Row variable (pick one)": "Variable de fila (elegir una)",
	"Run in: {0}": "Ejecutar en: {0}",
	"Same range": "Mismo rango",
	"Sample": "Muestra",
	"Sample 1": "Muestra 1",
	"Sample 2": "Muestra 2",
	"Sample estimate": "Estimador muestral",
	"Sample estimates": "Estimadores muestrales",
	"Sample means": "Media de cada muestra",
	"Sample standard deviations": "Desviación típica de cada muestra",
	"Sample sums": "Suma de cada muestra",
	"Sandwich estimator": "Estimador sandwich",
	"Save as a new data frame:": "Guardar como nuevo conjunto de datos:",
	"Save the R workspace as": "Guardar el espacio de trabajo de R como",
	"Save the graph as": "Guardar la gráfica como",
	"Save the output as": "Guardar la salida como",
	"Scale": "Parámetro de escala",
	"Scale (inverse rate)": "Parámetro de escala (tasa inversa)",
	"Score Test for Nonconstant Error Variance": "Test score para varianza de error no constante",
	"Screeplot": "Gráfica de sedimentación",
	"Search R Commander menus": "Buscar en los menús de R Commander",
	"Second Data Set (pick one)": "Segundo conjuntos de datos (seleccionar uno)",
	"Second model (pick one)": "Segundo modelo (elegir uno)",
	"Second variable (pick one)": "Segunda variable (elegir una)",
	"Select One Clustering Solution": "Seleccionar una solución de agrupación",
	"Select active data set": "Seleccionar conjunto de datos activo",
	"Select active model": "Seleccionar modelo activo",
	"Select function to plot:": "Seleccionar función a dibujar:",
	"Select function to provide:": "Seleccionar función a proporcionar:",
	"Select models (pick two or more)": "Elija los modelos (seleccione dos o más)",
	"Select one or more variables to modify their type:": "Seleccionar una o más variables para modificar su tipo:",
	"Select one table": "Elige una tabla",
	"Select the package archive": "Selecciona el archivo del paquete",
	"Select the working directory": "Selecciona el directorio de trabajo",
	"Select up to 5 levels and level-names for each within-subjects factor": "Seleccione hasta 5 niveles y nombres de nivel para cada factor intra-sujeto",
	"Select variable containing row names": "Seleccionar variable con nombres de filas",
	"Select variables\nloading on factor": "Selecionar variablescargando sobre factor",
	"Select variables (three or more)": "Selecciona variables (tres o más)",
	"Select variables to transform (one or more)": "Seleccionar variables a transformar (una o más)",
	"Semicolons [;]": "Punto y coma [;]",
	"Sequential (\"Type I\")": "Secuencial (\"Tipo I\")",
	"Shape": "Parámetro de forma",
	"Shape 1": "Forma 1",
	"Shape 2": "Forma 2",
	"Shapiro-Francia": "Shapiro-Francia",
	"Shapiro-Wilk": "Shapiro-Wilk",
	"Show axis scales": "Mostrar escala de los ejes",
	"Show counts or percentages in bars": "Mostrar el conteo o los porcentajes en barras",
	"Show cumulative probabilities": "Mostrar las probabilidades acumuladas",
	"Show depths": "Mostrar niveles",
	"Show graphically": "Mostrar gráficamente",
	"Show spread": "Mostrar extensión",
	"Show squared residuals": "Mostrar residuos cuadráticos",
	"Show surface grid lines": "Mostrar líneas de rejilla en la superficie",
	"Side-by-side (parallel)": "Lado a lado (paralelo)",
	"Simulated confidence envelope": "Bandas de confianza simuladas",
	"Single Linkage": "Enlace simple",
	"Skewness": "Asimetría",
	"Smooth line": "Líneas suavizadas",
	"Smooth lines": "Líneas suavizadas",
	"Smooth regression": "Regresión suavizada",
	"Sort Direction": "Sentido de Ordenación",
	"Sort Keys (select one or more)": "Claves de Orden (seleccione una o más)",
	"Sort by frequency": "Ordenado por frecuencia",
	"Spaces": "Espacios",
	"Span for smooth": "Amplitud para suavizado",
	"Spearman rank-order": "Coeficiente de Spearman",
	"Specify names": "Especificar nombres",
	"Specify up to 5 levels and level names for each within-subjects factor": "Especifique hasta 5 niveles y nombres de nivel para cada factor intra-sujeto",
	"Specify up to 8 levels (responses) and level names for the within-subjects factor": "Especifique hasta 8 niveles (respuestas) y nombres de los niveles para el factor intra-sujetos",
	"Specify:": "Especificar:",
	"Specify: ": "Especificar: ",
	"Spikes": "Líneas verticales",
	"Splines/Polynomials:\n(select variable and click)": "Splines/Polinomiales:\n(seleccionar variable y pulsar)",
	"Squared-Euclidian": "Euclídea al cuadrado",
	"Stack": "Apilar",
	"Stack the arf panel under the script instead of beside it": "Colocar el panel de arf debajo del script en vez de al lado",
	"Stacked areas": "Áreas apiladas",
	"Standard Deviation": "Desviación típica",
	"Standard Error of Mean": "Error típico de la media",
	"Standard deviation": "Desviación típica",
	"Standard deviation (log scale)": "Desviación típica (escala logarítmica)",
	"Standard deviations": "Desviaciones típicas",
	"Standard errors": "Errores típicos",
	"Start (optional)": "Inicio (opcional)",
	"Statistic": "Estadístico",
	"Studentized residuals": "Residuos studentizados",
	"Studentized test statistic": "Estadístico del contraste studentizado",
	"Style of Divided Stems": "Estilo de división de los tallos",
	"Style of Graph": "Estilo del gráfico",
	"Style of Group Bars": "Estilo del grupo de barras",
	"Style of plot": "Estilo del gráfico",
	"Subject ID variable (pick one)": "Variable de ID de sujeto (elija una)",
	"Subject ID variable: ": "Variable de ID del sujeto: ",
	"Subset expression": "Expresión de selección",
	"Success": "Éxito",
	"Sum": "Suma",
	"Sum (deviation) contrasts": "Contrastes de suma (desviación)",
	"Summarize by groups": "Resumir por grupos",
	"Supply level names": "Asignar nombres a los niveles",
	"Support": "Soporte",
	"Surfaces to Fit": "Superficies a ajustar",
	"Syntax colors disabled.": "Colores de sintaxis desactivados.",
	"Syntax colors enabled.": "Colores de sintaxis activados.",
	"Syntax colors: {0}": "Colores de sintaxis: {0}",
	"Tabs": "Tabuladores",
	"Target number of successes": "Número de éxitos",
	"Test Based On": "Test basado en",
	"Test by groups": "Test por grupos",
	"Test for First-Order Error Autocorrelation": "Test de autocorrelación de primer orden",
	"Test for Nonlinearity": "Test de no linealidad",
	"Test statistics value": "Valor del estadístico de contraste",
	"Tests to Perform": "Test a realizar",
	"Text size (points)": "Tamaño del texto (puntos)",
	"The arf panel opens below the script.": "El panel de arf se abre debajo del script.",
	"The arf panel opens beside the script.": "El panel de arf se abre al lado del script.",
	"The menus will close after choosing an option.": "Los menús se cerrarán al elegir una opción.",
	"The menus will stay open after choosing an option.": "Los menús seguirán abiertos al elegir una opción.",
	"The value must be at least {0}.": "El valor debe ser al menos {0}.",
	"The value must be at most {0}.": "El valor debe ser como máximo {0}.",
	"The value must be positive.": "El valor debe ser positivo.",
	"The {0} document collects the commands you run.": "El documento {0} recoge los comandos que ejecutes.",
	"There is no R terminal open.": "No hay ningún terminal de R abierto.",
	"There is no data set in the R session. Use Data > Load data set, Import data or New data set first.": "No hay ningún conjunto de datos en la sesión de R. Usa antes Datos > Cargar conjunto de datos, Importar datos o Nuevo conjunto de datos.",
	"There is no model in the R session. Fit one first (Statistics > Fit models).": "No hay ningún modelo en la sesión de R. Ajusta uno antes (Estadística > Ajuste de modelos).",
	"There is no {0} document yet. Use Edit > Edit R Markdown / knitr document first.": "Todavía no hay un documento {0}. Usa antes Editar > Editar documento R Markdown / knitr.",
	"To": "A",
	"To (<=)": "Hasta (<=)",
	"To right of graph": "A la derecha del gráfico",
	"Toggle word wrap of the output in the arf panel": "Activar o desactivar el ajuste de línea de la salida del panel de arf",
	"Too few variables selected": "Hay muy pocas variables seleccionadas",
	"Top center": "Arriba centro",
	"Top left": "Izquierda arriba",
	"Top right": "Derecha arriba",
	"Total": "Total",
	"Trace factor: ": "Factor de seguimiento: ",
	"Transformation Family": "Familia de transformaciones",
	"Treatment (dummy) contrasts": "Contrastes de tratamiento (dummy)",
	"Trim outliers": "Eliminar valores atípicos",
	"Tukey": "Tukey",
	"Tukey biweight": "Tukey biponderado",
	"Two Repeated-Measures Factors": "Factores con dos medidas repetidas",
	"Two-sided": "Bilateral",
	"Type 1": "Tipo 1",
	"Type 2": "Tipo 2",
	"Type 3": "Tipo 3",
	"Type of Confidence Intervals": "Tipo de Intervalo de Confianza",
	"Type of Correlation": "Tipo de correlación",
	"Type of Correlations": "Tipo de correlaciones",
	"Type of Model": "Tipo de Modelo",
	"Type of Test": "Tipo de prueba",
	"Type of Tests": "Tipos de test",
	"Type to filter menus; select an item to open it": "Escribe para filtrar los menús; selecciona una opción para abrirla",
	"Type to filter...": "Escribe para filtrar...",
	"Units": "Unidades",
	"Univariate": "Univariante",
	"Unknown": "Desconocida",
	"Unknown and equal": "Desconocidas e iguales",
	"Unknown and unequal": "Desconocidas y distintas",
	"Upper bound": "Límite superior",
	"Upper tail": "Cola derecha",
	"Use each level exactly once.": "Usa cada nivel exactamente una vez.",
	"Use each number from 1 to {0} exactly once.": "Usa cada número de 1 a {0} exactamente una vez.",
	"Use numbers": "Utilizar números",
	"Use sandwich estimator of\ncoefficient covariance matrix   ": "Usar el estimador sandwich de\nlos coeficientes de la matriz de covarianza   ",
	"Use sandwich estimator of    \ncoefficient standard errors": "Usar el estimador sandwich de \nlos errores estandáres de los coeficientes",
	"Value variable (pick one)": "Variable valor (Elegir una)",
	"Values of {0}, separated by commas": "Valores de {0}, separados por comas",
	"Variable": "Variable",
	"Variable (pick one or more)": "Variable (seleccione una o más)",
	"Variable (pick one)": "Variable (elegir una)",
	"Variable Names": "Nombres de las variables",
	"Variable name:": "Nombre de la variable:",
	"Variable names are not unique: {0}": "Los nombres de variable no son únicos: {0}",
	"Variable names in file:": "Nombres de las variables en el archivo:",
	"Variable names in first row of spreadsheet": "Nombre de las variables en la primera fila de la hoja de cálculo",
	"Variable names separated by commas": "Nombres de las variables separados por comas",
	"Variable to bin (pick one)": "Variable a segmentar (elegir una)",
	"Variable to edit": "Variable a editar",
	"Variable value(s)": "Valor(es) de la variable",
	"Variable(s) to delete (pick one or more)": "Variable(s) a borrar (elegir una o más)",
	"Variables (double-click to formula)": "Variables (doble clic para enviar a la fórmula)",
	"Variables (pick one or more)": "Variables (seleccione una o más)",
	"Variables (pick three or more)": "Variables (elegir tres o más)",
	"Variables (pick two or more)": "Variables (elegir dos o más)",
	"Variables (pick two)": "Variables (selecciona dos)",
	"Variables (select one or more)": "Variables (seleccionar una o más)",
	"Variables that vary by occasion (pick one or more)": "Variables que varían según la ocasión (elija una o más)",
	"Variables to aggregate\n(pick one or more)": "Variables a agregar\n (elige una o más)",
	"Variables to ignore (pick zero or more)": "Variables para ignorar (elija cero o más)",
	"Variables to recode (pick one or more)": "Variables a recodificar (elige una o más)",
	"Variance": "Varianza",
	"Variance Formula": "Fórmula de la varianza",
	"Variance estimations:": "Estimaciones de las varianzas:",
	"Variances": "Varianzas",
	"Varimax": "Varimax",
	"Wald statistic": "Estadístico de Wald",
	"Ward's Method": "Método de Ward",
	"Weight variable": "Variable de ponderación",
	"Weights": "Pesos",
	"Welch F-test not assuming equal variances": "Welch F-test sin suponer igualdas de varianzas",
	"Where R code runs: R terminal or arf Interactive panel": "Dónde se ejecuta el código R: terminal de R o panel Interactive de arf",
	"Where should R code run?": "¿Dónde debe ejecutarse el código R?",
	"White": "Blanco",
	"White space": "Espacio en blanco",
	"Width": "Ancho",
	"Within-Subject Factor": "Factor intra-sujetos",
	"Within-Subject Factors": "Factores intra-sujetos",
	"Within-subjects factors (pick one or more)": "Factores intra-sujetos (elija uno o más)",
	"Working...": "Trabajando...",
	"Write row names": "Escribir el nombre de las filas",
	"Write variable names": "Escribir los nombres de las variables",
	"X-Axis Scales in Different Panels": "Escalas del Eje X en diferentes paneles",
	"X-axis factor: ": "Factor eje X: ",
	"Y-Axis Scales in Different Panels": "Escalas del Eje Y en diferentes paneles",
	"Yeo-Johnson": "Yeo-Johnson",
	"Yes": "Sí",
	"adaptive kernel": "núcleo adaptativo",
	"all factors": "todos los factores",
	"and": "y",
	"and {0} more": "y {0} más",
	"arf panel: below the script": "Panel de arf: debajo del script",
	"arf panel: scroll long outputs": "Panel de arf: desplazar salidas largas",
	"arf panel: wrap long lines": "Panel de arf: ajustar líneas largas",
	"backward": "atrás",
	"backward/forward": "atrás/adelante",
	"binomial": "Binomial",
	"by:": "paso:",
	"cm": "cm",
	"deg. for polynomials: ": "g. de polinomios: ",
	"degrees of freedom": "grados de libertad",
	"df = ": "gl = ",
	"df for splines: ": "gl de los splines: ",
	"df(each term) = ": "gl(cada término) = ",
	"factor": "factor",
	"forward": "adelante",
	"forward/backward": "adelante/atrás",
	"gaussian": "Gaussiana",
	"inches": "pulgadas",
	"inverse.gaussian": "Gaussiana inversa",
	"k (number of balls drawn from the urn)": "k (número de bolas extraidas de la urna)",
	"kernel": "núcleo",
	"levels": "niveles",
	"m (number of white balls in the urn)": "m (número de bolas blancas en la urna)",
	"mean": "media",
	"median": "mediana",
	"n (number of black balls in the urn)": "n (número de bolas negras en la urna)",
	"name:": "nombre:",
	"natural\nspline": "spline\nnatural",
	"number of columns:": "número de columnas:",
	"number of rows:": "número de filas:",
	"orthogonal\npolynomial": "polinomio\nortogonal",
	"p-value": "p-valor",
	"pick at least {0}": "elige al menos {0}",
	"pixels": "píxeles",
	"poisson": "Poisson",
	"quantiles": "cuantiles",
	"quasibinomial": "Cuasibinomial",
	"quasipoisson": "Cuasi-Poisson",
	"raw\npolynomial": "polinomio\ncrudo",
	"separated by commas": "separados por comas",
	"to:": "hasta:",
	"with": "con",
	"x variable (pick one)": "variable x (elegir una)",
	"x-axis label": "Etiqueta del eje x",
	"x-values": "x-valores",
	"x-variable (pick one)": "variable x (elegir una)",
	"y variables (pick one or more)": "variables y (elegir una o más)",
	"y-axis label": "Etiqueta del eje y",
	"y-variable (pick one)": "variable y (elegir una)",
	"{0} data set(s) in the R session.": "{0} conjunto(s) de datos en la sesión de R.",
	"{0}: {1} rows, {2} columns.": "{0}: {1} filas, {2} columnas."
}; };
  __modules["main/rcmdr-service.js"] = function(require, module, exports, __filename, __dirname) {
'use strict';

const path = require('node:path');
const crypto = require('node:crypto');

const vendorRoot = path.join(__dirname, '..', 'vendor', 'rcmdr');
const catalog = require(path.join(vendorRoot, 'catalog'));
const commands = require(path.join(vendorRoot, 'data', 'commands.json'));
const tree = require(path.join(vendorRoot, 'data', 'tree.json'));
const functionsMap = require(path.join(vendorRoot, 'data', 'functions.json'));
const formmodel = require(path.join(vendorRoot, 'lib', 'formmodel.js'));
const { context } = require(path.join(vendorRoot, 'lib', 'rhelpers.js'));
const i18n = require(path.join(vendorRoot, 'lib', 'i18n.js'));
const report = require(path.join(vendorRoot, 'lib', 'report.js'));

const STATE_FIELDS = new Set(['dataset', 'model', 'models', 'hclust']);

// Reverse index: command id -> array of R function names from data/functions.json
const FNS_BY_CMD = new Map();
for (const [fnName, cmdIds] of Object.entries(functionsMap || {})) {
  for (const cid of cmdIds || []) {
    const key = String(cid);
    if (!FNS_BY_CMD.has(key)) FNS_BY_CMD.set(key, []);
    const arr = FNS_BY_CMD.get(key);
    if (!arr.includes(fnName)) arr.push(fnName);
  }
}

const FNS_IGNORE = new Set([
  'if', 'for', 'while', 'switch', 'return', 'function', 'new', 'Map', 'Set', 'Array', 'Object',
  'String', 'Number', 'Boolean', 'Math', 'JSON', 'RegExp', 'Error', 'Promise', 'parseInt', 'parseFloat',
  'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent', 'q', 'dv', 'id', 'num', 'join',
  'map', 'filter', 'find', 'some', 'every', 'reduce', 'push', 'slice', 'split', 'trim', 'replace',
  'includes', 'startsWith', 'endsWith', 'concat', 'flat', 'flatMap', 'sort', 'reverse', 'keys', 'values',
  'entries', 'assign', 'freeze', 'create', 'defineProperty', 'hasOwnProperty', 'toString', 'valueOf',
  'local', 'print', 'cat', 'c', 'list', 'paste', 'paste0', 'with', 'within'
]);

// Extra R function aliases for common statistical tests so searching e.g. "shapiro.test" finds normalityTest
const EXTRA_FN_ALIASES = {
  normalityTest: ['shapiro.test', 'ad.test', 'cvm.test', 'lillie.test', 'pearson.test', 'sf.test'],
  Hist: ['hist', 'truehist'],
  Boxplot: ['boxplot'],
  scatterplot: ['plot', 'xyplot'],
  scatterplotMatrix: ['pairs'],
  linePlot: ['matplot', 'plot'],
  BarPlot: ['barplot'],
  PieChart: ['pie'],
  DotPlot: ['dotchart', 'stripchart'],
  numSummary: ['summary', 'mean', 'sd', 'IQR', 'quantile'],
  'rcorr.adjust': ['cor', 'cor.test'],
  linearModel: ['lm'],
  generalizedLinearModel: ['glm'],
  oneWayAnova: ['aov', 'anova', 'oneway.test'],
  multiWayAnova: ['aov', 'Anova'],
  singleSampleTTest: ['t.test'],
  independentSamplesTTest: ['t.test'],
  pairedTTest: ['t.test']
};

// Enrich tree nodes in-place with R function names and target id so both sidebar & palette search
// match EN labels, ES labels, command IDs, and R function names regardless of active language.
function enrichTreeNodes(nodes) {
  for (const node of nodes || []) {
    if (node.sep) continue;
    if (node.children) {
      enrichTreeNodes(node.children);
    } else if (node.id) {
      const target = commands[node.id]?.target || node.id;
      const fns = new Set([...(FNS_BY_CMD.get(node.id) || []), ...(FNS_BY_CMD.get(target) || [])]);
      const spec = catalog[target];
      if (spec?.pkgs) {
        for (const p of spec.pkgs) fns.add(p);
      }
      if (typeof spec?.code === 'function') {
        const src = spec.code.toString();
        for (const m of src.matchAll(/(?:[A-Za-z0-9._]+::)?([A-Za-z.][A-Za-z0-9._]*)\s*\(/g)) {
          const fn = m[1];
          if (fn && fn.length > 1 && !FNS_IGNORE.has(fn) && !fn.startsWith('_')) {
            fns.add(fn);
          }
        }
      }
      for (const existing of [...fns]) {
        const aliases = EXTRA_FN_ALIASES[existing];
        if (aliases) {
          for (const a of aliases) fns.add(a);
        }
      }
      if (EXTRA_FN_ALIASES[target]) {
        for (const a of EXTRA_FN_ALIASES[target]) fns.add(a);
      }
      node.target = target;
      node.fns = [...fns];
    }
  }
}
enrichTreeNodes(tree);

function fold(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildMenuPaths(lang = 'en') {
  const paths = {};
  let order = 0;
  const walk = (nodes, trail) => {
    for (const node of nodes) {
      if (node.sep) continue;
      const label = node.label?.[lang] || node.label?.en || node.id || '';
      if (node.children) {
        walk(node.children, [...trail, label]);
      } else {
        const key = node.target || node.id;
        if (key && !(key in paths)) {
          paths[key] = { path: [...trail, label], order: order++, id: node.id, label };
        }
      }
    }
  };
  walk(tree, []);
  return paths;
}

function describeFields(fields, env) {
  const { t } = env;
  return (fields || []).map((f) => ({
    k: f.k,
    type: f.type,
    label: f.label === '' ? '' : t(f.label || f.k),
    multi: Boolean(f.multi),
    optional: Boolean(f.optional),
    filterable: Boolean(f.filterable),
    single: Boolean(f.single),
    compact: Boolean(f.compact),
    buttons: Boolean(f.buttons),
    mode: f.mode,
    free: f.type === 'var' && !env.vars,
    flags: f.items?.map(([key, text]) => [key, t(text)]),
    placeholder: f.type === 'file' ? f.def || '' : '',
    filters: f.filters || undefined,
    hasLhs: f.hasLhs,
    showBar: Boolean(f.showBar),
    heading: Boolean(f.heading),
    rhsLabel: f.rhsLabel ? t(f.rhsLabel) : undefined,
    cellDefault: f.cellDefault,
    strings:
      f.type === 'formula'
        ? {
            vars: t('Variables (double-click to formula)'),
            operators: t('Operators (click to formula):  '),
            splines: t('Splines/Polynomials:\n(select variable and click)'),
            bs: t('B-spline\n'),
            ns: t('natural\nspline'),
            poly: t('orthogonal\npolynomial'),
            raw: t('raw\npolynomial'),
            df: t('df for splines: '),
            deg: t('deg. for polynomials: ')
          }
        : undefined
  }));
}

function parseTabLines(lines, labelColumn) {
  return (lines || []).map((line) => {
    const [value, description] = String(line).split('\t');
    return labelColumn === 2 && description
      ? { value, label: description, description: value }
      : { value, label: value, description };
  });
}

function makeCtx(ds, { state, activeModel, settings = {} } = {}) {
  const c = context(ds, { objects: state?.objects });
  c.model = activeModel;
  c.cranMirror = settings.cranMirror || 'https://cloud.r-project.org';
  c.packageDownloads = settings.packageDownloads || '~/.cache/r-commander-studio/packages';
  c.kindOf = (v) => state?.datasets?.[ds]?.vars?.find((x) => x.name === v)?.kind;
  c.varNames = (state?.datasets?.[ds]?.vars || []).map((x) => x.name);
  c.nvars = state?.datasets?.[ds]?.vars?.length;
  c.nrows = state?.datasets?.[ds]?.rows;
  c.isDiscrete = (v) => Boolean(state?.datasets?.[ds]?.vars?.find((x) => x.name === v)?.discrete);
  c.nlevelsOf = (v) => state?.datasets?.[ds]?.vars?.find((x) => x.name === v)?.levels;
  c.modelClass = (state?.models || []).find((m) => m.name === activeModel)?.cls;
  return c;
}

class RcmdrService {
  constructor() {
    this._sessions = new Map();
    this._language = 'es';
    this._settings = {
      cranMirror: 'https://cloud.r-project.org',
      packageDownloads: '~/.cache/r-commander-studio/packages'
    };
    this._menuPathsCache = {
      en: buildMenuPaths('en'),
      es: buildMenuPaths('es')
    };
  }

  setLanguage(lang) {
    this._language = lang === 'en' ? 'en' : 'es';
    i18n.setLanguage(this._language);
    return this._language;
  }

  getLanguage() {
    return this._language;
  }

  updateSettings(patch = {}) {
    Object.assign(this._settings, patch);
    return { ...this._settings };
  }

  getTree(lang) {
    if (lang) this.setLanguage(lang);
    return tree;
  }

  /**
   * Collects every leaf command id reachable from data/tree.json.
   */
  getAllTreeCommandIds() {
    const ids = new Set();
    const walk = (nodes) => {
      for (const n of nodes) {
        if (n.sep) continue;
        if (n.children) walk(n.children);
        else if (n.id) ids.add(n.id);
      }
    };
    walk(tree);
    return ids;
  }

  /**
   * Accent-insensitive bilingual search across all 371 R Commander commands (matches EN, ES, menu path, and id).
   */
  searchCommands(query = '', lang = this._language) {
    const words = fold(query).trim().split(/\s+/).filter(Boolean);
    const items = [];
    const seen = new Set();

    const walk = (nodes, trailEn = [], trailEs = []) => {
      for (const node of nodes) {
        if (node.sep) continue;
        const enLabel = node.label?.en || node.id || '';
        const esLabel = node.label?.es || enLabel;
        if (node.children) {
          walk(node.children, [...trailEn, enLabel], [...trailEs, esLabel]);
        } else if (node.id && !seen.has(node.id)) {
          seen.add(node.id);
          const fns = node.fns || [];
          const haystack = fold(
            [...trailEn, ...trailEs, enLabel, esLabel, node.id, node.target || '', ...fns].join(' ')
          );
          if (!words.length || words.every((w) => haystack.includes(w))) {
            const label = lang === 'es' ? esLabel : enLabel;
            const altLabel = lang === 'es' ? enLabel : esLabel;
            const pathArr = lang === 'es' ? trailEs : trailEn;
            items.push({
              id: node.id,
              label,
              altLabel: altLabel !== label ? altLabel : '',
              labelEn: enLabel,
              labelEs: esLabel,
              path: pathArr.join(' ▸ '),
              pathEn: trailEn.join(' ▸ '),
              pathEs: trailEs.join(' ▸ '),
              fns,
              color: node.color || ''
            });
          }
        }
      }
    };
    walk(tree);
    return items;
  }

  /**
   * MenuHover parity with r-commander-play/lib/hover.js: maps an R function name to its R Commander menu paths.
   */
  getMenuHover(fnName, lang = this._language) {
    if (!fnName) return null;
    const clean = String(fnName).split('::').pop();
    const ids = functionsMap[clean];
    if (!ids || !ids.length) return null;
    const paths = this._menuPathsCache[lang === 'es' ? 'es' : 'en'];
    const entries = ids
      .filter((id) => paths[id])
      .sort((a, b) => paths[a].order - paths[b].order)
      .map((id) => ({
        id: paths[id].id,
        path: paths[id].path.join(' ▸ '),
        label: paths[id].label
      }));
    if (!entries.length) return null;
    return {
      fn: clean,
      total: entries.length,
      entries: entries.slice(0, 6)
    };
  }

  getCatalogSummary() {
    const menus = tree
      .filter((n) => !n.sep && n.label)
      .map((n) => ({
        label: n.label,
        id: n.id || null,
        childCount: Array.isArray(n.children) ? n.children.filter((c) => !c.sep).length : 0
      }));
    const commandList = Object.entries(commands).map(([id, meta]) => {
      const target = meta.target || id;
      const spec = catalog[target];
      return {
        id,
        label: meta.label,
        target,
        needsDataset: spec ? spec.ds !== false : false,
        needsModel: Boolean(spec?.needsModel),
        fieldCount: spec?.fields?.length || 0,
        pkgs: spec?.pkgs || []
      };
    });
    return {
      count: commandList.length,
      menus,
      commands: commandList
    };
  }

  getTitle(id) {
    const label = commands[id]?.label || id;
    return i18n.t(label).replace(/\.\.\.$/, '').replace(/…$/, '');
  }

  getSpec(id) {
    const target = commands[id]?.target || id;
    return catalog[target];
  }

  async _enrichLayout(session, layoutItems, queryFn) {
    const { spec, env, rowsCache, listCache, lastFor } = session;
    const fields = spec.fields || [];
    for (const item of layoutItems) {
      if (item.listFor !== undefined) {
        const field = fields.find((f) => f.k === item.k);
        const key = `${item.k}:${item.listFor}`;
        if (item.listFor && !listCache.has(key)) {
          const lines = queryFn
            ? (await queryFn(field.exprFor(item.listFor, env.ctx), field.timeout || 25000)) || []
            : [];
          listCache.set(key, parseTabLines(lines, field.labelColumn));
        }
        item.items = item.listFor ? listCache.get(key) || [] : [];
        if (lastFor[item.k] !== item.listFor) {
          item.set = field.selectAll
            ? item.items.map((i) => i.value)
            : item.items.slice(0, 1).map((i) => i.value);
          lastFor[item.k] = item.listFor;
        }
        continue;
      }
      if (item.rowsFor) {
        if (!rowsCache.has(item.rowsFor)) {
          const levels = queryFn
            ? (await queryFn(`levels(as.factor(${env.ctx.dv(item.rowsFor)}))`)) || []
            : [];
          rowsCache.set(item.rowsFor, levels);
        }
        item.rows = rowsCache.get(item.rowsFor);
      }
    }
    return layoutItems;
  }

  async openCommand(id, { state, activeDataset, activeModel, lang, queryFn, settings = {} } = {}) {
    if (lang) this.setLanguage(lang);
    const mergedSettings = { ...this._settings, ...settings };
    const t = i18n.t;
    const spec = this.getSpec(id);
    const title = this.getTitle(id);

    if (!spec) {
      return { kind: 'error', error: `Unknown R Commander command: ${id}` };
    }
    if (spec.url) {
      return { kind: 'url', url: spec.url, title };
    }
    if (spec.vscode) {
      return { kind: 'editorAction', action: spec.vscode, args: spec.args || [], title, id };
    }
    if (spec.run) {
      return { kind: 'reportAction', id, title };
    }
    if (spec.select) {
      return { kind: 'select', target: spec.select, title };
    }
    if (spec.refresh) {
      return { kind: 'refresh', title };
    }

    const needsDataset = spec.ds !== false;
    const dsNames = Object.keys(state?.datasets || {});
    let ds = activeDataset;
    if (needsDataset) {
      if (!dsNames.length) {
        return {
          kind: 'warning',
          message: t('There is no data set in the R session. Use Data > Load data set, Import data or New data set first.')
        };
      }
      if (!ds || !dsNames.includes(ds)) {
        ds = dsNames[0];
      }
    }

    // Intercept View / Edit dataset directly into Studio's Interactive Table Viewer!
    if (id === 'viewDataSet' || id === 'viewData') {
      return { kind: 'viewTable', name: ds, editable: false, title: ds };
    }
    if (id === 'editDataSet') {
      return { kind: 'viewTable', name: ds, editable: true, title: ds };
    }

    let model = activeModel;
    if (spec.needsModel) {
      const models = state?.models || [];
      if (!models.length) {
        return {
          kind: 'warning',
          message: t('There is no model in the R session. Fit one first (Statistics > Fit models).')
        };
      }
      if (!model || !models.some((m) => m.name === model)) {
        model = models[0].name;
      }
    }

    const ctx = makeCtx(ds, { state, activeModel: model, settings: mergedSettings });
    const fields = spec.fields || [];

    if (!fields.length || spec.noForm?.(ctx)) {
      const values = {};
      if (spec.after) {
        const ui = this._makeUiAdapter({ ctx, queryFn, t });
        const ok = await spec.after(values, ui, ctx);
        if (ok === false) return { kind: 'cancelled' };
      }
      const code = spec.code ? spec.code(values, ctx) : '';
      return {
        kind: 'direct',
        id,
        title,
        code,
        pkgs: spec.pkgs || [],
        activeDataset: spec.activeDataset?.(values) || null,
        activeModel: spec.activeModel?.(values) || null,
        detectNew: Boolean(spec.detectNew)
      };
    }

    const extra = {};
    for (const field of fields.filter((f) => f.type === 'table' && f.colsExpr)) {
      extra[field.k] = queryFn ? (await queryFn(field.colsExpr(ctx))) || [] : [];
    }
    for (const field of fields.filter((f) => f.type === 'installed' || f.type === 'rlist')) {
      if (field.type === 'rlist' && field.of) continue;
      if (field.type === 'rlist') {
        const lines = queryFn ? (await queryFn(field.expr(ctx), field.timeout || 25000)) || [] : [];
        extra[field.k] = lines;
        if (!lines.length && field.emptyMessage && field.emptyStops) {
          return { kind: 'warning', message: t(field.emptyMessage) };
        }
      } else {
        const all = queryFn ? (await queryFn('sort(.packages(all.available = TRUE))')) || [] : [];
        extra[field.k] = all.filter((n) => !field.filter || new RegExp(field.filter).test(n));
      }
    }

    const env = {
      t,
      state,
      vars: state?.datasets?.[ds]?.vars,
      activeModel: model,
      ctx,
      extra,
      dataset: ds,
      settings: mergedSettings
    };

    const sessionId = crypto.randomBytes(8).toString('hex');
    const session = {
      sessionId,
      id,
      title,
      spec,
      env,
      needsDataset,
      rowsCache: new Map(),
      listCache: new Map(),
      lastFor: {}
    };
    this._sessions.set(sessionId, session);

    const rawValues = formmodel.initial(fields, env);
    const layoutItems = await this._enrichLayout(session, formmodel.layout(fields, rawValues, env), queryFn);

    const datasets =
      needsDataset && state && dsNames.length > 0
        ? Object.values(state.datasets).map((d) => ({
            name: d.name,
            description: `${d.rows} × ${d.columns}`
          }))
        : [];
    const subtitle = [ds && `${t('Data set')}: ${ds}`, model && `${t('Model')}: ${model}`]
      .filter(Boolean)
      .join('   ·   ');

    return {
      kind: 'form',
      sessionId,
      id,
      title,
      subtitle,
      dataset: ds,
      datasets,
      fields: describeFields(fields, env),
      values: rawValues,
      layout: layoutItems,
      strings: {
        run: this._language === 'es' ? 'Ejecutar' : 'Run',
        insert: this._language === 'es' ? 'Insertar en script' : 'Insert in Script',
        runAndInsert: this._language === 'es' ? 'Ejecutar e insertar' : 'Run & Insert',
        cancel: t('Cancel'),
        reset: t('Reset'),
        browse: t('Browse...'),
        none: t('(none)'),
        filter: t('Type to filter...'),
        levels: t('Levels'),
        newOrder: t('New order'),
        oldLevels: t('Old levels'),
        newName: t('New name'),
        oldName: t('Old name'),
        freeHint: t('R did not answer; type variable names separated by commas'),
        dataset: t('Data set')
      }
    };
  }

  async updateLayout(sessionId, { rawValues, dirty = {}, queryFn } = {}) {
    const session = this._sessions.get(sessionId);
    if (!session) throw new Error('Dialog session expired');
    const fields = session.spec.fields || [];
    const rawLayout = formmodel.layout(fields, rawValues, session.env, dirty);
    const layout = await this._enrichLayout(session, rawLayout, queryFn);
    return { layout };
  }

  async switchDataset(sessionId, datasetName, { queryFn } = {}) {
    const session = this._sessions.get(sessionId);
    if (!session) throw new Error('Dialog session expired');
    const { env, spec } = session;
    const dsObj = env.state?.datasets?.[datasetName];
    if (!dsObj) throw new Error(`Dataset not found: ${datasetName}`);

    env.dataset = datasetName;
    env.vars = dsObj.vars;
    env.ctx = makeCtx(datasetName, {
      state: env.state,
      activeModel: env.activeModel,
      settings: env.settings
    });
    session.rowsCache.clear();
    session.listCache.clear();
    session.lastFor = {};

    const fields = spec.fields || [];
    const rawValues = formmodel.initial(fields, env);
    const layout = await this._enrichLayout(session, formmodel.layout(fields, rawValues, env), queryFn);
    const subtitle = [
      `${env.t('Data set')}: ${datasetName}`,
      env.activeModel && `${env.t('Model')}: ${env.activeModel}`
    ]
      .filter(Boolean)
      .join('   ·   ');

    return {
      dataset: datasetName,
      subtitle,
      fields: describeFields(fields, env),
      values: rawValues,
      layout
    };
  }

  async resetDialog(sessionId, { queryFn } = {}) {
    const session = this._sessions.get(sessionId);
    if (!session) throw new Error('Dialog session expired');
    const fields = session.spec.fields || [];
    const rawValues = formmodel.initial(fields, session.env);
    const layout = await this._enrichLayout(session, formmodel.layout(fields, rawValues, session.env), queryFn);
    return { values: rawValues, layout };
  }

  _makeUiAdapter({ ctx, queryFn, t, filePicker }) {
    return {
      ctx,
      t,
      query: (expr, timeout) => (queryFn ? queryFn(expr, timeout) : Promise.resolve([])),
      file: (field, label) => (filePicker ? filePicker(field, label) : Promise.resolve(undefined)),
      dir: (field, label) => (filePicker ? filePicker({ ...field, type: 'dir' }, label) : Promise.resolve(undefined)),
      pick: async (_label, items, many) => (many ? items.slice(0, 1) : items[0]?.value ?? items[0]?.label ?? items[0]),
      text: async ({ def }) => (def !== undefined ? String(def) : '')
    };
  }

  async submitDialog(sessionId, { rawValues, queryFn, filePicker } = {}) {
    const session = this._sessions.get(sessionId);
    if (!session) throw new Error('Dialog session expired');
    const { spec, env, title, id } = session;
    const fields = spec.fields || [];

    const errors = formmodel.validate(fields, rawValues, env);
    if (Object.keys(errors).length) {
      return { ok: false, errors };
    }

    const values = formmodel.normalize(fields, rawValues);
    const problem = spec.check?.(values);
    if (problem) {
      return { ok: false, errors: { __form: env.t(problem) } };
    }

    if (spec.after) {
      const ui = this._makeUiAdapter({ ctx: env.ctx, queryFn, t: env.t, filePicker });
      const ok = await spec.after(values, ui, env.ctx);
      if (ok === false) {
        return { ok: false, cancelled: true };
      }
    }

    const code = spec.code ? spec.code(values, env.ctx) : '';
    if (!code) {
      return {
        ok: false,
        errors: { __form: spec.emptyMessage ? env.t(spec.emptyMessage) : env.t('No code generated.') }
      };
    }

    // Apply side effects like saving CRAN mirror / package download folder
    if (spec.apply) {
      await spec.apply(values, {
        updateSetting: (k, v) => this.updateSettings({ [k]: v })
      });
    }

    return {
      ok: true,
      id,
      title,
      code,
      pkgs: spec.pkgs || [],
      dataset: env.dataset || null,
      activeDataset: spec.activeDataset?.(values) || null,
      activeModel: spec.activeModel?.(values) || null,
      detectNew: Boolean(spec.detectNew),
      settings: { ...this._settings }
    };
  }

  closeDialog(sessionId) {
    this._sessions.delete(sessionId);
  }
}

module.exports = {
  RcmdrService,
  catalog,
  commands,
  tree,
  functionsMap,
  formmodel,
  i18n,
  report,
  STATE_FIELDS
};

  };
  __modules["shared/r-superscripts.js"] = function(require, module, exports, __filename, __dirname) {
// Unicode superscripts in R code (6*1.8093², x⁻¹, 2¹⁰, e⁽ⁿ⁺¹⁾) are not valid R.
// rewriteSuperscripts() turns each run of superscript characters into R's ^
// operator before the code reaches R. Strings, raw strings, backtick names and
// comments are left untouched.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StudioSuperscripts = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SUP = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')',
    'ⁿ': 'n', 'ⁱ': 'i', '·': '.'
  };
  // '·' only counts as a decimal point inside a run that already started.
  const STARTERS = new Set(Object.keys(SUP).filter((c) => c !== '·'));
  const SUP_RE = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]/;

  function convertRun(run) {
    const plain = run.replace(/./gu, (c) => SUP[c]);
    // A bare number (x², 2¹⁰, 1.5²·⁵) needs no parentheses: ^ binds tightest.
    if (/^\d+(\.\d+)?$/.test(plain)) return `^${plain}`;
    if (/^\(.*\)$/.test(plain) && balanced(plain)) return `^${plain}`;
    // An unclosed leading '(' (e.g. 10⁽10) or 10⁽¹⁰)) opens an exponent group
    // whose closing ')' is typed as normal ASCII later in the expression.
    if (plain.startsWith('(') && unclosedOpenParen(plain)) return `^${plain}`;
    return `^(${plain})`;
  }

  function balanced(s) {
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      if (depth === 0 && i < s.length - 1) return false;
    }
    return depth === 0;
  }

  function unclosedOpenParen(s) {
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      if (depth < 0) return false;
      if (depth === 0 && i < s.length - 1) return false;
    }
    return depth > 0;
  }

  function findMatchingParen(src, openIdx) {
    let depth = 0;
    for (let i = openIdx; i < src.length; i++) {
      const c = src[i];
      if (c === '"' || c === "'") {
        i++;
        while (i < src.length && src[i] !== c) i += src[i] === '\\' ? 2 : 1;
        continue;
      }
      if (c === '(') depth++;
      else if (c === ')') {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function rewriteSuperscripts(code) {
    const src = String(code ?? '');
    if (!SUP_RE.test(src)) return src;
    let out = '';
    let i = 0;
    const n = src.length;
    while (i < n) {
      const c = src[i];
      // Comment: copy to end of line
      if (c === '#') {
        const end = src.indexOf('\n', i);
        const stop = end === -1 ? n : end;
        out += src.slice(i, stop);
        i = stop;
        continue;
      }
      // Raw strings: r"(...)", R'[...]', r"---{...}---"
      if ((c === 'r' || c === 'R') && (src[i + 1] === '"' || src[i + 1] === "'") && !/[\w.]/.test(src[i - 1] || '')) {
        const m = /^[rR](["'])(-*)([([{])/.exec(src.slice(i, i + 64));
        if (m) {
          const close = { '(': ')', '[': ']', '{': '}' }[m[3]] + m[2] + m[1];
          const end = src.indexOf(close, i + m[0].length);
          const stop = end === -1 ? n : end + close.length;
          out += src.slice(i, stop);
          i = stop;
          continue;
        }
      }
      // Quoted strings and `backtick names`
      if (c === '"' || c === "'" || c === '`') {
        let j = i + 1;
        while (j < n && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
        const stop = Math.min(n, j + 1);
        out += src.slice(i, stop);
        i = stop;
        continue;
      }
      if (STARTERS.has(c)) {
        let j = i;
        while (j < n && SUP[src[j]] !== undefined) j++;
        // A trailing '·' is a middle dot, not part of the exponent
        while (j > i && src[j - 1] === '·') j--;
        const run = src.slice(i, j);
        // e.g. e⁻(0.1535*15) -> e^(-(0.1535*15))
        if ((run === '⁻' || run === '⁺') && src[j] === '(') {
          const close = findMatchingParen(src, j);
          if (close !== -1) {
            const sign = run === '⁻' ? '-' : '+';
            const inner = rewriteSuperscripts(src.slice(j + 1, close));
            out += `^(${sign}(${inner}))`;
            i = close + 1;
            continue;
          }
        }
        out += convertRun(run);
        i = j;
        continue;
      }
      out += c;
      i++;
    }
    return out;
  }

  // R Markdown: rewrite only the code inside ```{r ...} chunks and `r inline` code.
  function rewriteSuperscriptsInRmd(text) {
    const src = String(text ?? '');
    if (!SUP_RE.test(src)) return src;
    const lines = src.split('\n');
    const out = [];
    let chunk = null; // lines of the R chunk being read
    let fence = '';
    for (const line of lines) {
      if (!chunk) {
        const open = /^(\s*)(`{3,})\s*\{\s*r\b/i.exec(line);
        if (open) {
          chunk = [];
          fence = open[2];
          out.push(line);
        } else {
          out.push(line.replace(/`r ([^`]*)`/g, (_m, expr) => '`r ' + rewriteSuperscripts(expr) + '`'));
        }
      } else if (new RegExp('^\\s*' + fence + '\\s*$').test(line)) {
        if (chunk.length) out.push(rewriteSuperscripts(chunk.join('\n')));
        out.push(line);
        chunk = null;
      } else {
        chunk.push(line);
      }
    }
    if (chunk && chunk.length) out.push(rewriteSuperscripts(chunk.join('\n')));
    return out.join('\n');
  }

  return { rewriteSuperscripts, rewriteSuperscriptsInRmd };
});

  };
  __modules["main/fs-pure.js"] = function(require, module, exports, __filename, __dirname) {
'use strict';
function parseDelimited(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const src = String(text ?? '');

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Drop trailing empty row
  while (rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') {
    rows.pop();
  }
  if (!rows.length) {
    return { columns: [], rows: [] };
  }
  const headers = rows[0].map((h, idx) => h.trim() || `V${idx + 1}`);
  const dataRows = rows.slice(1).map((r) => headers.map((_, idx) => (r[idx] !== undefined ? r[idx] : '')));
  return { columns: headers, rows: dataRows };
}

function escapeCsvCell(val, delimiter = ',') {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(delimiter) || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function serializeDelimited(columns, rows, delimiter = ',') {
  const lines = [columns.map((c) => escapeCsvCell(c, delimiter)).join(delimiter)];
  for (const r of rows) {
    lines.push(r.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter));
  }
  return lines.join('\n') + '\n';
}

function toMarkdownTable(columns, rows, maxRows = 200) {
  const escMd = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const head = `| ${columns.map(escMd).join(' | ')} |`;
  const sep = `| ${columns.map(() => '---').join(' | ')} |`;
  const body = rows.slice(0, maxRows).map((r) => `| ${r.map(escMd).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

module.exports = { parseDelimited, serializeDelimited, toMarkdownTable };

  };

  const rcmdrMod = __require('', 'main/rcmdr-service.js');
  const supMod = __require('', 'shared/r-superscripts.js');
  const fsPure = __require('', 'main/fs-pure.js');
  window.WebRcmdrBundle = {
    RcmdrService: rcmdrMod.RcmdrService,
    report: rcmdrMod.report,
    rewriteSuperscripts: supMod.rewriteSuperscripts,
    rewriteSuperscriptsInRmd: supMod.rewriteSuperscriptsInRmd,
    parseDelimited: fsPure.parseDelimited,
    serializeDelimited: fsPure.serializeDelimited,
    toMarkdownTable: fsPure.toMarkdownTable,
    runnerRSource: "# Everything run_code prints is also kept in this file, which \"Save output\" writes out (Rcmdr's output window).\r\noutput_log_file <- function() file.path(tempdir(), \"rcp-output.txt\")\r\n\r\n# Writes the kept output to `file` without the terminal colors, as Rcmdr saves its output window.\r\nsave_output <- function(file) {\r\n  log <- output_log_file()\r\n  text <- if (file.exists(log)) readLines(log, warn = FALSE, encoding = \"UTF-8\") else character()\r\n  text <- gsub(\"\\033\\\\[[0-9;]*m\", \"\", text)\r\n  writeLines(text, file, useBytes = TRUE)\r\n  message(\"Output saved to \", file)\r\n  invisible(file)\r\n}\r\n\r\nrun_code <- function(code, skip_help = TRUE, skip_commands = character(),\r\n                     limit_output = TRUE, max_output_items = 24L, require = character(),\r\n                     quiet = FALSE, syntax_colors = FALSE, fixed_notation = FALSE) {\r\n  try(patch_view(), silent = TRUE)\r\n  for (pkg in require) {\r\n    if (!requireNamespace(pkg, quietly = TRUE)) {\r\n      stop(\"Package '\", pkg, \"' is required. Install it from the R Commander menu (Tools > Install package(s)...) or with: \",\r\n           \"install.packages(\\\"\", pkg, \"\\\", repos = \\\"https://cloud.r-project.org\\\")\", call. = FALSE)\r\n    }\r\n  }\r\n  if (!quiet) message(\"R Play: \", if (limit_output) paste0(\"preview \", max_output_items, \" entries\") else \"normal output\",\r\n          \"; help skipping \", if (skip_help) \"ON\" else \"OFF\",\r\n          if (length(skip_commands)) paste0(\"; skipping \", paste(skip_commands, collapse = \", \")) else \"\")\r\n  # Fixed notation: 2.789e-05 prints as 0.00002789 (R's scipen penalty), only while this run lasts.\r\n  if (isTRUE(fixed_notation)) {\r\n    previous_scipen <- options(scipen = 999L)\r\n    on.exit(options(previous_scipen), add = TRUE)\r\n  }\r\n  if (limit_output) {\r\n    if (length(max_output_items) != 1L || !is.numeric(max_output_items) ||\r\n        !is.finite(max_output_items) || max_output_items < 1L ||\r\n        max_output_items > 1000000L || max_output_items != floor(max_output_items)) {\r\n      stop(\"Output preview size must be a whole number between 1 and 1000000.\")\r\n    }\r\n    previous <- options(max.print = as.integer(max_output_items))\r\n    on.exit(options(previous), add = TRUE)\r\n  }\r\n\r\n  # Keep the source text, so the echo shows the code as it was written (spacing and\r\n  # comments included). Each expression is echoed from the end of the previous one, so\r\n  # the comments above it come along, and the lines of skipped commands never do.\r\n  expressions <- parse(text = code, keep.source = TRUE)\r\n  srcfile <- attr(expressions, \"srcfile\")\r\n  srcrefs <- attr(expressions, \"srcref\")\r\n  display_lines <- sub(\"[ \\t\\r]+$\", \"\", srcfile$lines)\r\n  if (isTRUE(syntax_colors)) display_lines <- color_source(expressions, display_lines)\r\n\r\n  command_name <- function(expression) {\r\n    if (!is.call(expression)) return(\"\")\r\n    head <- expression[[1L]]\r\n    if (is.symbol(head)) return(as.character(head))\r\n    # A curried call such as pkg::f(x)(y) has a call as its head; only pkg::f is a name to look at.\r\n    if (is.call(head) && is.symbol(head[[1L]]) && as.character(head[[1L]]) %in% c(\"::\", \":::\")) {\r\n      return(paste0(as.character(head[[2L]]), \"::\", as.character(head[[3L]])))\r\n    }\r\n    \"\"\r\n  }\r\n\r\n  names <- vapply(expressions, command_name, character(1))\r\n  unqualified <- sub(\"^.*::\", \"\", names)\r\n  skip <- names %in% skip_commands | unqualified %in% skip_commands\r\n  if (skip_help) {\r\n    skip <- skip | unqualified %in% c(\"?\", \"??\", \"help\", \"help.search\")\r\n  }\r\n\r\n  if (any(skip)) {\r\n    message(\"Skipped: \", paste(unique(names[skip]), collapse = \", \"))\r\n  }\r\n  if (all(skip)) return(invisible(NULL))\r\n\r\n  source_lines <- function(first, last) {\r\n    if (last < first) character() else display_lines[seq.int(first, last)]\r\n  }\r\n  # Comment lines get their own prompt; the expression gets \"> \" and then \"+ \" as R does.\r\n  echo <- function(lines, expression_lines) {\r\n    lines <- sub(\"[ \\t\\r]+$\", \"\", lines)\r\n    lead <- length(lines) - expression_lines\r\n    while (lead > 0L && !nzchar(trimws(lines[1L]))) { lines <- lines[-1L]; lead <- lead - 1L }\r\n    lead <- max(lead, 0L)\r\n    prompts <- c(rep(\"> \", lead), \"> \", rep(\"+ \", max(length(lines) - lead - 1L, 0L)))\r\n    cat(paste0(prompts, lines), sep = \"\\n\")\r\n  }\r\n\r\n  # What is printed while an expression runs is also appended to the output log (but not the saving itself).\r\n  sinks <- sink.number()\r\n  on.exit(while (sink.number() > sinks) sink(), add = TRUE)\r\n  previous_end <- 0L\r\n  for (i in seq_along(expressions)) {\r\n    first <- srcrefs[[i]][1L]\r\n    last <- srcrefs[[i]][3L]\r\n    start <- if (previous_end >= first) first else previous_end + 1L\r\n    lines <- source_lines(start, last)\r\n    previous_end <- last\r\n    if (skip[i]) next\r\n    if (!unqualified[i] %in% \"save_output\") sink(output_log_file(), append = TRUE, split = TRUE)\r\n    echo(lines, last - first + 1L)\r\n    result <- tryCatch(withVisible(eval(expressions[[i]], globalenv())), error = function(e) {\r\n      # An error at the top level of the script reads \"Error: message\", as in the console.\r\n      call <- conditionCall(e)\r\n      if (is.call(call) && identical(call[[1L]], quote(eval))) e$call <- NULL\r\n      stop(e)\r\n    })\r\n    if (result$visible) print(result$value)\r\n    while (sink.number() > sinks) sink()\r\n  }\r\n  trailing <- source_lines(previous_end + 1L, length(srcfile$lines))\r\n  trailing <- sub(\"[ \\t\\r]+$\", \"\", trailing[nzchar(trimws(trailing))])\r\n  if (length(trailing)) cat(paste0(\"> \", trailing), sep = \"\\n\")\r\n  invisible(NULL)\r\n}\r\n\r\n# Color the parsed source rather than guessing tokens with regexes. Results keep\r\n# their own print methods, and every colored span resets the terminal palette.\r\ncolor_source <- function(expressions, lines) {\r\n  tokens <- utils::getParseData(expressions)\r\n  if (is.null(tokens)) return(lines)\r\n  colors <- c(COMMENT = \"90\", STR_CONST = \"32\", NUM_CONST = \"36\",\r\n              SYMBOL_FUNCTION_CALL = \"34\", SYMBOL_PACKAGE = \"34\",\r\n              FUNCTION = \"35\", IF = \"35\", ELSE = \"35\", FOR = \"35\",\r\n              WHILE = \"35\", REPEAT = \"35\", IN = \"35\", NEXT = \"35\", BREAK = \"35\",\r\n              LEFT_ASSIGN = \"33\", RIGHT_ASSIGN = \"33\", EQ_ASSIGN = \"33\",\r\n              SPECIAL = \"33\", PIPE = \"33\")\r\n  tokens <- tokens[tokens$terminal & tokens$token %in% names(colors), ]\r\n  for (line in seq_along(lines)) {\r\n    chars <- strsplit(lines[[line]], \"\", fixed = TRUE)[[1L]]\r\n    if (!length(chars)) next\r\n    # R's parser expands tabs to eight-column stops; Unicode uses character columns.\r\n    columns <- integer(length(chars)); column <- 1L\r\n    for (i in seq_along(chars)) {\r\n      columns[[i]] <- column\r\n      column <- if (chars[[i]] == \"\\t\") column + 8L - (column - 1L) %% 8L else column + 1L\r\n    }\r\n    styles <- rep(\"\", length(chars))\r\n    spans <- tokens[tokens$line1 <= line & tokens$line2 >= line, ]\r\n    for (i in seq_len(nrow(spans))) {\r\n      span <- spans[i, ]\r\n      first <- if (span$line1 == line) span$col1 else 1L\r\n      last <- if (span$line2 == line) span$col2 else Inf\r\n      styles[columns >= first & columns <= last] <- colors[[span$token]]\r\n    }\r\n    runs <- rle(styles); end <- cumsum(runs$lengths); start <- end - runs$lengths + 1L\r\n    lines[[line]] <- paste0(vapply(seq_along(start), function(i) {\r\n      text <- paste0(chars[seq.int(start[[i]], end[[i]])], collapse = \"\")\r\n      if (nzchar(runs$values[[i]])) paste0(\"\\033[\", runs$values[[i]], \"m\", text, \"\\033[0m\") else text\r\n    }, character(1)), collapse = \"\")\r\n  }\r\n  lines\r\n}\r\n\r\n\r\n# Answers a query from the editor: evaluates `expr` in the global environment and\r\n# writes the result, one element per line, to `file` (atomically, so the editor\r\n# never reads a half-written file).\r\nwrite_query <- function(file, expr) {\r\n  # The helpers (session_info) are on the search path, the user's objects in the global environment.\r\n  out <- tryCatch(as.character(eval(parse(text = expr), globalenv())),\r\n                  error = function(e) character())\r\n  tmp <- paste0(file, \".tmp\")\r\n  writeLines(enc2utf8(out), tmp, useBytes = TRUE)\r\n  file.rename(tmp, file)\r\n  invisible(NULL)\r\n}\r\n\r\n# One tab-separated record per line: D data frame, V variable, M model, H hclust\r\n# solution, O any other object name.\r\nsession_info <- function() {\r\n  env <- globalenv()\r\n  out <- character()\r\n  for (n in ls(env)) {\r\n    o <- tryCatch(get(n, envir = env), error = function(e) NULL)\r\n    out <- c(out, paste(\"O\", n, sep = \"\\t\"))\r\n    if (is.data.frame(o)) {\r\n      out <- c(out, paste(\"D\", n, nrow(o), ncol(o), sep = \"\\t\"))\r\n      for (v in names(o)) {\r\n        x <- o[[v]]\r\n        kind <- if (is.ordered(x)) \"ordered\" else if (is.factor(x)) \"factor\" else if (is.logical(x)) \"logical\"\r\n                else if (is.numeric(x)) \"numeric\" else if (is.character(x)) \"character\"\r\n                else \"other\"\r\n        nlev <- if (is.factor(x)) nlevels(x) else if (is.character(x) || is.logical(x))\r\n                  length(unique(x[!is.na(x)])) else 0L\r\n        disc <- is.numeric(x) && length(unique(x[!is.na(x)])) <= 10L &&\r\n                all(x[!is.na(x)] == floor(x[!is.na(x)]))\r\n        out <- c(out, paste(\"V\", n, v, kind, nlev, if (isTRUE(disc)) 1L else 0L, sep = \"\\t\"))\r\n      }\r\n    } else if (inherits(o, \"hclust\")) {\r\n      out <- c(out, paste(\"H\", n, sep = \"\\t\"))\r\n    } else if (inherits(o, c(\"lm\", \"glm\", \"multinom\", \"polr\", \"merMod\"))) {\r\n      out <- c(out, paste(\"M\", n, class(o)[1L], sep = \"\\t\"))\r\n    }\r\n  }\r\n  out\r\n}\r\n\r\n# Makes the functions of R Commander and its plug-ins available in the session,\r\n# as library(Rcmdr) does, but without opening the Tk window: the packages Rcmdr\r\n# and each plug-in depend on are attached, and the exports of Rcmdr and the\r\n# plug-ins go in one search-path entry. An empty `plugins` means every installed\r\n# RcmdrPlugin.* package. Safe to call on every run.\r\n# Attaches the R Commander functions only when `code` mentions one of their names (loading\r\n# Rcmdr and its dependencies takes a few hundred MB, so plain R scripts should not pay for it).\r\nattach_rcmdr_if_used <- function(code, names_file, plugins = character()) {\r\n  if (\"Rcmdr functions\" %in% search() || !file.exists(names_file)) return(invisible(FALSE))\r\n  used <- tryCatch({\r\n    parsed <- parse(text = code, keep.source = TRUE)\r\n    # Names in strings count too, e.g. contrasts(x) <- \"contr.Treatment\" needs car.\r\n    tokens <- utils::getParseData(parsed)\r\n    strings <- gsub(\"^[\\\"']|[\\\"']$\", \"\", tokens$text[tokens$token == \"STR_CONST\"])\r\n    c(all.names(parsed), strings)\r\n  }, error = function(e) NULL)\r\n  if (is.null(used)) return(invisible(FALSE))   # unparsable: run_code reports the syntax error\r\n  used <- unique(used)\r\n  used <- used[used %in% readLines(names_file, encoding = \"UTF-8\")]\r\n  if (!length(used)) return(invisible(FALSE))\r\n  # Names the user already has (own definitions, packages they attached) need nothing.\r\n  if (all(vapply(used, exists, logical(1), envir = globalenv()))) return(invisible(FALSE))\r\n  attach_rcmdr(plugins)\r\n}\r\n\r\nattach_rcmdr <- function(plugins = character()) {\r\n  entry <- \"Rcmdr functions\"\r\n  if (entry %in% search()) return(invisible(TRUE))\r\n  if (!requireNamespace(\"Rcmdr\", quietly = TRUE)) return(invisible(FALSE))\r\n  if (!length(plugins)) {\r\n    plugins <- grep(\"^RcmdrPlugin\\\\.\", .packages(all.available = TRUE), value = TRUE)\r\n  }\r\n  plugins <- plugins[vapply(plugins, requireNamespace, logical(1), quietly = TRUE)]\r\n  quietly <- function(expr) suppressWarnings(suppressMessages(expr))\r\n  depends <- function(pkg) {\r\n    field <- utils::packageDescription(pkg)$Depends\r\n    if (is.null(field)) return(character())\r\n    names <- trimws(sub(\"\\\\(.*$\", \"\", strsplit(field, \",\")[[1L]]))\r\n    setdiff(names, c(\"R\", \"base\", \"stats\", \"graphics\", \"grDevices\", \"utils\", \"datasets\", \"methods\"))\r\n  }\r\n  for (pkg in unique(unlist(lapply(c(\"Rcmdr\", plugins), depends)))) {\r\n    if (!paste0(\"package:\", pkg) %in% search() && requireNamespace(pkg, quietly = TRUE)) {\r\n      quietly(library(pkg, character.only = TRUE))\r\n    }\r\n  }\r\n  env <- attach(NULL, name = entry)\r\n  for (pkg in c(\"Rcmdr\", plugins)) {\r\n    namespace <- asNamespace(pkg)\r\n    for (name in getNamespaceExports(pkg)) {\r\n      assign(name, get(name, envir = namespace), envir = env)\r\n    }\r\n  }\r\n  message(\"R Play: R Commander functions loaded (\", paste(c(\"Rcmdr\", plugins), collapse = \", \"), \")\")\r\n  invisible(TRUE)\r\n}\r\n\r\n# The viewer of the R extension writes lists as JSON, which fails for lists that\r\n# carry a class jsonlite does not know (a histogram, a test result...), so clicking\r\n# such an object in the Workspace panel raised \"No method asJSON S3 class\".\r\n# Convert the object into a plain list the viewer can write, element by element:\r\n# classes are dropped, functions and calls become their source text.\r\njson_safe <- function(x, depth = 0L) {\r\n  if (depth > 12L) return(paste(utils::capture.output(utils::str(x, max.level = 1L)), collapse = \"\\n\"))\r\n  if (is.function(x) || is.language(x) || is.environment(x)) return(paste(deparse(x), collapse = \"\\n\"))\r\n  if (is.data.frame(x)) return(x)\r\n  if (is.list(x)) return(lapply(unclass(x), json_safe, depth + 1L))\r\n  if (is.null(oldClass(x))) return(x)\r\n  ok <- !inherits(try(jsonlite::toJSON(x, auto_unbox = TRUE), silent = TRUE), \"try-error\")\r\n  if (ok) x else tryCatch(as.vector(unclass(x)), error = function(e) paste(format(x), collapse = \" \"))\r\n}\r\n\r\n# Wrap View(): the original viewer goes first, so tables and ordinary objects\r\n# behave exactly as before. Only if it fails, retry with the object made\r\n# JSON-safe, and as a last resort show its structure as text.\r\npatch_view <- function() {\r\n  ns <- asNamespace(\"utils\")\r\n  current <- get(\"View\", envir = ns)\r\n  if (isTRUE(attr(current, \"rcp_fallback\"))) return(invisible(FALSE))\r\n  wrapped <- function(x, title = deparse(substitute(x))) {\r\n    force(title)\r\n    tryCatch(current(x, title), error = function(first) {\r\n      tryCatch(current(json_safe(x), title),\r\n               error = function(second) current(utils::capture.output(utils::str(x)), title))\r\n    })\r\n  }\r\n  attr(wrapped, \"rcp_fallback\") <- TRUE\r\n  for (env in Filter(Negate(is.null), list(ns, if (\"package:utils\" %in% search()) as.environment(\"package:utils\")))) {\r\n    locked <- bindingIsLocked(\"View\", env)\r\n    if (locked) unlockBinding(\"View\", env)\r\n    assign(\"View\", wrapped, envir = env)\r\n    if (locked) lockBinding(\"View\", env)\r\n  }\r\n  invisible(TRUE)\r\n}\r\n",
    version: "0.1.46"
  };
})();