# Chrome Web Store listing

The texts and answers for the extension's page in the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole). Copy the content of each box into the field of the same name. Keep this file up to date when a feature, a permission or the privacy section of the README changes.

## Store listing tab

### Name

Comes from `src/manifest.json`; it cannot be typed in the dashboard.

```text
SFMC UX Tools
```

### Summary (at most 132 characters)

Comes from `description` in `src/manifest.json`; it cannot be typed in the dashboard.

```text
Fills the gaps in Salesforce Marketing Cloud Engagement and Next: data extension search, transactional messages, code checks.
```

### Description

Never list product, app or language names in a row, such as "in Contact Builder, Email Studio, Journey Builder and CloudPages": Google rejected 5.0.0 for that as excessive keywords (violation "Yellow Argon", 2026-12-22). Name the one app a feature belongs to, or say "in most apps".

```text
SFMC UX Tools fills the gaps in Salesforce Marketing Cloud, right inside the screens you already use. No extra pages and no new tools to learn: Marketing Cloud just works better. Install it and it works; there is nothing to set up.

Not affiliated with, endorsed by or supported by Salesforce.

IN YOUR LANGUAGE
• Everything the extension writes shows in the language of your Marketing Cloud user, in all seven languages Marketing Cloud is translated into.
• No setting needed: it follows the Culture Code of your user. Other languages show English, as Marketing Cloud does.

SEARCH A DATA EXTENSION ON EVERY FIELD
• In Contact Builder, the Records tab searches any field, not only the primary key.
• It also searches data extensions without a primary key, where Marketing Cloud offers no search at all.
• Type the start of a value; % stands for any text.

JUMP BETWEEN THE DATA EXTENSIONS OF A FOLDER
• In Email Studio, click the name of the open data extension in the path above it to see the others of the same folder.
• Type to narrow the list down, and pick one to open it, without going back to the folder first.

TRANSACTIONAL SMS, PUSH, OTT AND EMAIL MESSAGES
• A new entry in the Mobile Studio menu lists your transactional messages, which Marketing Cloud otherwise only shows through its API.
• Search, sort and filter them by status, and open their details.
• Create, change and delete them in a form that offers your codes, keywords, apps and contents.
• The text of an SMS is written in a code editor with AMPscript colours and help, and its length is counted.
• Transactional emails are listed too, read only: they belong to a transactional send journey in Journey Builder, and the details link their content, data extension and list folder.
• A clear message names the permission or role that is missing when your user may not read or change them.

AUDIT TRAIL ON SCREEN
• A new entry in the user menu, below Setup, lists the changes and sign-ins Marketing Cloud records, which it otherwise only hands out through its API or as an exported file.
• Pick the days, filter by user, action or object type, search, and open the details of one event, with a link to the query, automation, data extension or asset that was changed.
• Download what you see as a CSV file, to keep it or open it in a spreadsheet.
• A clear message tells you which role is needed when your user may not read them.

BUSINESS RULES ON SCREEN
• A new entry in the user menu lists the business rules of your account, the switches and limits only Salesforce Support can change, which Marketing Cloud shows nowhere. It can also compare them across all your business units and save the comparison as a CSV file. While it compares, every Marketing Cloud tab is covered by a box that shows how far it is.
• Your own changes in Setup are picked up: the business unit you are in is read again and its column brought up to date.
• See in plain words whether a rule is on, its number or text, its default and when it was changed.
• Search by name or description, or show only the rules that are on, off or changed.
• Rules the extension cannot explain show their raw values, marked as not decoded, instead of a guess.
• Know what a rule does? One click opens a new GitHub issue with the rule's name filled in, to share it or to improve a description.

AUTOMATION STUDIO: MANY AUTOMATIONS AT ONCE
• A small symbol in front of each automation shows who gets an email about failed and completed runs. Point at it to read the addresses and notes.
• Tick automations and edit their notifications together: add or remove addresses for all of them, or write a new note.
• Pause, activate or delete the automations you ticked in one go.
• A window first lists what will change and what is left alone, and why. Nothing happens before you confirm.
• Each automation is read again right before and after it is changed. Marketing Cloud's own automations are never touched.

SETUP: USERS OF ROLES AND BUSINESS UNITS
• Manage Users on a role or a business unit: tick people and remove them together, or pick several people and add them in one go.
• Manage Users, Manage Roles and Manage Business Units also on the details of a role, a business unit and a user, not only in the lists.
• A window lists every change first. Your own access and the last administrator are never removed.
• Deleting roles or business units: the question names what you ticked and who still has it, and business units that still have users are left out.
• The Setup menu leads back to the list, and the address in the browser names the open role, user or business unit, so you can send it.

DATA EXTENSIONS: RETENTION AND SYNCHRONIZATION
• Email Studio shows a Data Retention box on the open data extension: what is deleted and when, which Email Studio otherwise hides behind Manage Policies. Edit opens Manage Policies.
• A data extension synchronized from Salesforce (Marketing Cloud Connect) explains what that means: synced records count as contacts, one object cannot be unsynchronized alone, and date/time values arrive in US Central time.

DELETE IN MOBILE STUDIO
• Delete SMS and push messages from their lists, several at once. Marketing Cloud itself offers no delete there.
• A dialog first names every message that will be deleted.
• Messages that a transactional message or a journey still needs are refused, with a link to what uses them.

LINKS TO WHAT YOU HAVE OPEN
• The address in the browser follows the asset you open in Content Builder and the place you are at in Contact Builder, so you can send it to a coworker who has the extension.
• Links to data extensions, lists and folders in Email Studio open the view, not an empty page.
• A button with the share sign copies a link to the panels Transactional Messages, Business Rules & Settings, the automation calendar and the Audit Trail, on the same tab or message.
• A link into another business unit asks before it switches.
• The browser's Back and Forward buttons work in Content Builder and Contact Builder.

MISTAKES SHOWN BEFORE YOU SAVE
• AMPscript and server-side JavaScript (SSJS): mistakes underlined, with one-click fixes for many of them.
• SQL query activity: Marketing Cloud's own check runs while you type and marks the field or data extension that does not exist.
• Content Builder: a <script> that Marketing Cloud would silently cut out on save is underlined, and so is HTML typed into the text editor.

HELP IN THE CODE EDITORS
• AMPscript and SSJS in colour, in Content Builder, CloudPages and the script activity of Automation Studio, in a light or dark theme.
• Suggestions for functions, objects and your own variables, and explanations with parameters, an example and links when you point at code.
• The { } button or Shift+Alt+F tidies up the layout of your code: scripts, page markup, styles and queries. Ctrl+S saves.
• Ctrl+click jumps to where a function or variable is defined.

MARKETING CLOUD NEXT
• In the content editor, AMPscript and Handlebars are explained and suggested, including what the editor itself leaves out.
• Code that Marketing Cloud Next does not support, unknown Handlebars helpers and blocks that are not closed are underlined.
• Shift+Alt+F formats the code.

SMALL FIXES FOR EVERYDAY ANNOYANCES
• Dates and times follow your Marketing Cloud user in most apps. Point at a date to read what Marketing Cloud wrote.
• Drag the menu of Email Studio wider to read long folder names.
• A name or key pasted with the mouse is used where Marketing Cloud would ignore it.
• An automation's name is kept when you click Save.
• The browser no longer fills your saved logins into a new user.
• Select all scopes of an installed package with one click.
• The browser's own right-click menu in the code editor.

FOR TEAMS THAT DEPLOY
• New items get a key made from their name, such as Welcome_series, in place of a random one. A key you type yourself is kept, and existing items are never changed.
• Journey Builder asks for a real name before a journey called "New Journey" with a date is saved, and shows the journey's key.

PRIVATE
• Nothing is collected and nothing is sent anywhere but to Marketing Cloud itself.
• What it stores stays in your browser: your choices on the options page and a few notes it needs to work, such as the width of a menu. The privacy policy lists them all.
• Open source under the MIT license: https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools

Built by Jörn Berkefeld, the developer behind SFMC DevTools (mcdev), with the same language service as the SFMC Language Service extension for VS Code.
```

### Category

```text
Developer Tools
```

### Language

```text
English
```

### Graphic assets

| Asset              | Size                                          | Needed            | Source                                                                                                                       |
| ------------------ | --------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Store icon         | 128 × 128 PNG                                 | yes               | `src/icons/icon128.png`                                                                                                      |
| Screenshots        | 1280 × 800 (or 640 × 400) PNG or JPEG, 1 to 5 | at least 1        | `store/images/screenshot-1.jpg` … `screenshot-5.jpg`, made from the README pictures of the demo pages (made-up content only) |
| Small promo tile   | 440 × 280 PNG or JPEG                         | see the dashboard | `store/images/promo-small-440x280.jpg`                                                                                       |
| Marquee promo tile | 1400 × 560 PNG or JPEG                        | no                | `store/images/promo-marquee-1400x560.jpg`                                                                                    |
| Promo video        | YouTube link                                  | no                | none                                                                                                                         |

Upload them in their order: 1 the search on every field of a data extension, 2 the panel Transactional Messages, 3 underlined mistakes in the code editors, 4 deleting in Mobile Studio, 5 links to what is open.

The pictures show what fills a gap for everyone. Readable keys and the journey name check stay in the description only.

### Additional fields

| Field          | Value                                                           |
| -------------- | --------------------------------------------------------------- |
| Official URL   | none                                                            |
| Homepage URL   | `https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools`        |
| Support URL    | `https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/issues` |
| Mature content | No                                                              |

## Privacy tab

### Single purpose

```text
SFMC UX Tools improves the user interface of Salesforce Marketing Cloud for the people who work in it: language help and formatting in its code editors, keys made from names, a list of transactional messages, screens for its Audit Trail and its business rules, notes on the retention and synchronization of data extensions, changes to many automations or to the users of roles and business units at once, dates in the user's own time zone, its texts in the user's language, and small fixes to its screens. It only runs on Marketing Cloud's own pages.
```

### Permission justification: storage

```text
Stores the user's choices from the extension's options page (editor theme, format on save, readable keys, journey names, context menu) in chrome.storage.sync. In chrome.storage.local, on this computer only, it keeps five things: a short list (at most 200 entries of kind, key and two dates) of transactional messages that Marketing Cloud lists but cannot open, so that the panel leaves them out without requesting them again; the ids and names of the business units of the accounts the user opened, so that a shared link can say which business unit it belongs to (a button on the options page deletes this list); the width the user gave the menu of Email Studio, a number; the language of the Marketing Cloud user, such as de-DE, per Marketing Cloud stack, so that the extension's texts show in that language; and the names of the actions the user unticked in the Audit Trail panel, so that they stay hidden the next time. Nothing else is stored in extension storage, and nothing leaves the browser.
```

### Permission justification: scripting

```text
The language service for server-side JavaScript includes TypeScript and is about 4 MB, too large to run as a content script in every frame. When a Content Builder or Automation Studio page shows a code editor, the service worker loads this one file of the extension, editor-typescript.js, into that document with chrome.scripting.executeScript. It is never used for anything else and never loads code from outside the extension package.
```

### Host permission justification (at most 1,000 characters)

```text
The extension only runs on Salesforce Marketing Cloud's own pages:
- *.marketingcloudapps.com: Content Builder, Automation Studio, Contact Builder, Journey Builder, Mobile Studio and the Setup menu. The stack number differs per account, so the host cannot be narrower; include globs limit the scripts to these apps. This host also lets the scripting permission load the bundled language service into code editors there.
- *.exacttarget.com: the Marketing Cloud frame (Mobile Studio menu, panels for transactional messages, Audit Trail and Business Rules), Email Studio, Setup (also roles, business units, users) and Installed Packages, each limited to the exact pages in the manifest.
- *.lightning.force.com/cmsAuthor/contentEditor.app: the content editor of Marketing Cloud Next; the subdomain differs per account.
It reads and changes these pages only to add its editor help, fixes and features, and sends requests only to Marketing Cloud's own servers, through the page the user is logged in to.
```

### Remote code

Answer **No, I am not using remote code**.

```text
All JavaScript is part of the extension package. The bundles are built with esbuild before packaging; nothing is fetched or evaluated at run time.
```

### Data usage

Proposed answer: tick **no** data type. The extension reads page content and the code in the editor inside the page only, and the only requests it makes are the ones the user starts on Marketing Cloud (a check whether a key is free, the lists and changes of transactional messages, the notifications, schedules and status of the automations in the list of Automation Studio, and the changes, pauses, activations and deletes of automations the user confirms, the users, roles and business units on the Setup pages for the users of a role or a business unit, and the changes to them the user confirms, the user's own time zone and locale, to show dates in them, the data extension the user opens, to show its retention and whether it is synchronized, the Audit Trail the user opens, and the item a change names when the user opens that change, which are shown and kept only in the memory of the page, except as a CSV file the user downloads to their own computer, and the business rules the user opens or compares across business units, which are shown and kept at most in the session storage of that browser tab until it is closed, or in a CSV file the user downloads), sent to Marketing Cloud's own servers through the page. Nothing reaches the developer or any third party.

If you would rather declare it: tick **Website content**, and the dashboard will then ask for a privacy policy URL (see below).

Tick all three certifications:

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

### Privacy policy URL

Works once the repository is public:

```text
https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/blob/main/PRIVACY.md
```

## Distribution tab

| Field      | Value                                       |
| ---------- | ------------------------------------------- |
| Payments   | Free of charge                              |
| Visibility | Public (later uploads keep this visibility) |
| Regions    | All regions                                 |
