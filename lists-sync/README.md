# How bills and shared events get to the phone

`sync.gs` is a small Google Apps Script. Once an hour it fills in the phone's Bills and Calendar pages by itself.

- **Bills:** from the tab `Bills` of the household's finance spreadsheet, and only the rows with `Yes` under `Household`. The other tabs are never opened. Columns are found by name: Bill, Provider, Amount, Currency, Period, Due date, Payment page, Status (Open, Paid, On hold; a row with any other status stays out), Paid on, Household. Long numbers are taken out, and a link loses what comes after `?`.
- **Events:** the Family calendar, and events on the owner's calendar that the other one is invited to. Flights that Google reads out of mail stay out, because the trip page has the right ones.

It never writes to the spreadsheet or the calendars. In the lists it only touches entries it made itself, which have a `src` (`sheet` or `calendar`). A bill ticked as paid on the phone stays paid. What can't be read stays as it was.

## Set it up

1. Open the spreadsheet as its owner, then Extensions, Apps Script. Being attached to that one file is what lets the script ask for that file alone. Anyone who can edit the spreadsheet can also edit the script, so keep that to the owner.
2. Put in `sync.gs` and `appsscript.json` (Project settings shows the manifest file).
3. In Project settings add three script properties: `PROJECT` (the Firebase project), `WITH` (the address that is invited to shared events) and `FAMILY` (the id of the Family calendar). They are never in this repository.
4. Run `start` once and allow what Google asks. `stop` ends it.

Checked with made-up data by `npx tsx scripts/check-lists-sync.ts`.
