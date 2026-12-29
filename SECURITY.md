# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 3.x | Yes |
| 2.4.x | No. Please upgrade to 3.x |
| below 2.4.0 | No. Values from the data were inserted as HTML in the filter list: please upgrade |

## Reporting a problem

Please open a [private security advisory](https://github.com/pfkbn172/vanillajs-excelike-table/security/advisories/new) instead of a public issue.

## What the table takes care of

| | |
|---|---|
| Values, column titles, filter lists, rules, saved settings | Always inserted as text, never as HTML |
| CSV | Quoted as in RFC 4180. Text starting with `=` `+` `-` `@`, a tab or their full-width forms gets a leading `'`, so that a spreadsheet does not run it. Plain numbers such as `-5` stay numbers |
| Saved settings | Checked entry by entry when they are read; damaged or manipulated parts are dropped |
| Keys such as `__proto__` | Ordinary column keys; no prototype is changed |
| Content-Security-Policy | Works with `default-src 'self'`: no inline styles, no `eval`, no requests |

## What you take care of

Two things are inserted as HTML on purpose:

1. **Strings returned by your own `render`.**
2. **All values when you set `renderCellHTML: true`.**

If they can contain something people typed, use `format`, or return an element:

```js
format: (value) => `No. ${value}`                                                              // text
render: (value) => Object.assign(document.createElement('strong'), { textContent: value })   // element
render: (value) => `<strong>${value}</strong>`                                                 // unsafe
```

## Data kept in the browser

With `persistSettings` (on by default) the view a person has chosen is kept in `localStorage`: sorting, filters, widths, rules and so on. Filters and rules contain values from the data. If those must not stay in the browser, use `persistSettings: false`, or list only harmless parts, for example `persistSettings: ['widths', 'theme']`.
