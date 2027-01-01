# FileSure · Company Story

A static, browser-only reading of a company's filings. All scripts, fonts and artwork are local. No build step, API keys or dependencies.

## Run locally

With Node.js 22, run `node scripts/preview.mjs` from this folder and open [the local page](http://127.0.0.1:4180/). Stop the preview with Ctrl+C. Serve the folder over HTTP because the browser loads modules and a JSON file.

Use **Load JSON** to try [a different fictional company](examples/another-company.json). Files are read in memory. **Restore sample** returns to the supplied data.

## Check the results

- `node --test` runs the processing and story tests.
- With the preview running, [browser checks](http://127.0.0.1:4180/test/browser.html) exercise the real page at 320px. Also try the keyboard manually. Focus the selected chart year, use the arrow keys, then press Shift+Tab and Enter. The viewer should open that same year. Escape should return to View filings.
- `node scripts/inspect.mjs` prints the annual results and source references.
- [DATA.md](DATA.md) explains the accepted inputs, calculations and review rules.

## Files

The data modules produce years, source links and review items. `src/story.mjs` chooses milestones and turns filings into sentences. `src/performance.mjs` draws two charts with a shared year selection and independent axes from `src/scale.mjs`. Compare the trend within each chart and use the table to compare exact amounts.

`src/evidence.mjs` identifies the selected figures, older versions and duplicate copies by original row index. The filing count includes earlier versions but counts identical copies only once. `src/app.mjs` manages the page, source viewer and local files.

For static hosting, serve `index.html`, `style.css`, `filings.json`, `src/` and the runtime assets in `assets/` together. Serve .mjs files as JavaScript. The preview script is only for local use.

The factory illustration is decorative, generated for the fictional sample. It disappears on import. Inter and Source Serif 4 are bundled with their licenses. The supplied company and figures are fictional.
