# The finance page's database rule

The page is `public/dashboards/finance/`. Its code is public like everything here. What keeps the money private is this rule in Firebase, so **no real data goes in before the steps below are done**. Merging to `main` doesn't publish the rule: only the owner of the Firebase project can.

## Turn it on (Ben, in the Firebase console, project `home-dashboard-bs`)

1. **Firestore, Data.** Make a collection `financeAccess` with a document `members`, and in it a field `emails` of type array. Add the Google addresses that may see the finances, in small letters, exactly as they appear in the Google account.
2. **Firestore, Rules.** Keep a copy of the rules that are there now. Then paste the part of `finance.rules` between "copy from here" and "to here" inside the existing `match /databases/{database}/documents { ... }`. If an older finance part is there, replace only that part. Don't touch the other rules.
3. **Look for a rule that covers everything**, such as `match /{document=**}`. In Firestore it's enough that one rule allows something, so a wide rule would open the finances to everyone it lets in. If there is one, narrow it to the household lists first.
4. Publish, and check in the Rules Playground: a `get` of `/finance/home` is denied without sign-in, and denied for an address that isn't on the list.

To take someone off, remove the address from `financeAccess/members`.

## Test it

```sh
cd finance-rules
npm install
npm test        # needs Java 21
```

It uses a database on your own computer and made-up accounts. The workflow **Finance rule** runs it on GitHub whenever something here changes. It tests this file alone, not the rules that are live.
