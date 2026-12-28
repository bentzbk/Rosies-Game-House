# How the finances get to the page

Nobody uploads anything. Every week:

1. The bank and card download arrives in Shay's Drive, as before.
2. Claude reads it, sorts the new transactions and leaves a `finance-DATE.json` file in the folder `in/`.
3. `sync.gs`, a Google Apps Script in Shay's account, looks there every ten minutes, checks the file with the page's own checks (`logic.js`) and saves it to Firestore. Open pages change by themselves.
4. The other way, once an hour, it writes `finance-state.json` with what people sorted, answered and changed, so Claude learns from it before the next update.

What people did on the page always wins over a file. A file that isn't right goes to `failed/` with the reason, and nothing of it is saved. Without a connection it waits. There is no key or password anywhere: the script uses the permission of the account it runs in.

## Set it up

1. **Ben, Google Cloud, IAM, project `home-dashboard-bs`:** give Shay's account two roles, *Cloud Datastore User* and *Service Usage Consumer*. The first can read and write every list in this Firestore, not only the finances.
2. **Ben, Firebase, Firestore, Rules:** publish the part of `finance-rules/finance.rules` between "copy from here" and "to here", in place of the finance part that is there now. Do this before the page that needs it is merged.
3. `node finance-sync/build.mjs`, and put the two files of `finance-sync/dist` in a new project at script.google.com, in Shay's account.
4. In its settings add the script properties `PROJECT` (`home-dashboard-bs`) and `FOLDER` (the id of the private Drive folder).
5. Run `start` once. Google asks Shay to allow Firestore, Drive, outside connections and timers. `stop` ends it all.

Tested with made-up data against a database inside the test: `cd finance-rules && npm install && npm test`.
