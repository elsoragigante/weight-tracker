# Weight Tracker

A private, offline weight log with your weight drawn as a ridgeline. Double-click **`Weight Tracker.html`** to open it. There is no server, no account, nothing to install and no build step.

![Weight Tracker showing a year of weekly weigh-ins as a ridgeline, with the year before behind it](docs/screenshot.png)

*The weights shown are made up.*

## Using it

- Type your weight and press Return. The date is today's; change it to add an older weigh-in. There is one weigh-in per date, so saving again on the same date updates it.
- The graph shows 3 months, 1 year or everything. The paler ridge is the same time a year earlier. A dotted line means more than six weeks passed between weigh-ins.
- Set your height once in **Settings** to see your BMI.
- **lb / kg** switches everything between pounds and metric. Nothing you entered is altered.
- **Weigh-ins** lists every entry, to edit or delete.

## Your data

- Everything is saved in your browser as you go, on this computer only. Another browser starts empty, and clearing the browser's website data erases it.
- **Back up** (or Cmd+S) downloads a copy, `weight-tracker-YYYY-MM-DD.json`. An orange dot on the button means a backup is due. **Restore a backup** in Settings loads one.
- **Export spreadsheet** in Settings downloads every weigh-in as a CSV file for Numbers or Excel.
- Git ignores backups, spreadsheets and Apple Health files, so your health data stays out of the repository.

## Moving to a new version

Press **Back up** first, replace the folder with the new one in the same place, and open it. If it opens empty, restore the backup.

The typeface is Figtree, under the SIL Open Font License (`app/fonts/LICENSE.txt`).
