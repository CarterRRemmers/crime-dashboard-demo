# Crime & Calls for Service Dashboard (portfolio demo)

An interactive statistics dashboard for a police department. It shows crimes, arrests, calls for service, traffic enforcement and 911 center activity by month and by year.

> **All data here is fictitious.** "Port Calder" is a made-up city, and every number was randomly generated. The demo has the same structure as a real production dashboard, which runs on non-public data.

## Features

- **Search and browse:** a search box that understands synonyms, so "DUI" finds DWI and "crash" finds accidents. Next to it, a menu of about 670 crime and call types grouped by category.
- **Compare up to 8 items:** colors stay with each item, and you can optionally combine the selection into one total, with a warning when that would double-count.
- **Month and year views:** line or bar charts, hover tooltips with a crosshair, and keyboard navigation.
- **Totals up front:** the year-to-date total, monthly average, highest month and change from the prior year.
- **Honest partial-year handling:** the current year is labeled year-to-date, and years with no data show as gaps, not zeros.
- **Items tracked for only one year** are shown by month only.
- **Percentages and averages** (such as 911 answer times) are averaged, never added up.
- **Data table and CSV download** under every chart.
- **Shareable links:** the full view is saved in the URL.
- **Dark mode, responsive layout and print styles.**
- **Accessibility:** the chart colors are checked for color-blind separation and contrast in both light and dark mode.

## How it's built

- **No frameworks and no build step:** plain HTML, CSS and JavaScript, with hand-drawn SVG charts.
- **Data:** `data.js` holds all the data. In production it's generated each month by a Python script that parses the department's Excel workbook (sections, sub-items, totals and partial months) and publishes through GitHub and Vercel.
- **Deployment:** it runs on any static host. Open `index.html` directly, or deploy the folder as-is.

## Files

| File | What it is |
|---|---|
| `index.html` | Page layout |
| `styles.css` | Styles, light and dark themes |
| `app.js` | Search, selection, charts, tiles, table and CSV |
| `data.js` | Fictitious data set |
| `assets/` | Fictional department logo and badge |
