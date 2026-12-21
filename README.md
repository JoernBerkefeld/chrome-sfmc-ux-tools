# SFMC UX Tools

A Chrome extension with usability helpers for Salesforce Marketing Cloud Engagement, and for the content editor of Marketing Cloud Next.

Brought to you by Jörn Berkefeld, the developer behind [SFMC DevTools (mcdev)](https://github.com/Accenture/sfmc-devtools).

> Not affiliated with, endorsed by or supported by Salesforce.

<a href="https://chromewebstore.google.com/detail/icngdchkbniamebbmhebciohjimfmjej"><img src="images/chrome-web-store-badge.png" alt="Available in the Chrome Web Store" width="206" height="58"></a>

## TL;DR

Install it and Marketing Cloud gets easier to work in. Nothing to set up.

- **Code editors you can read:** AMPscript and SSJS in colour, in a light or dark theme.
- **Help while you type:** suggestions, explanations when you point at code, and mistakes underlined before you save.
- **Warnings before Content Builder throws code away:** a `<script>` for the browser in an email, email template or content block, and an HTML tag typed into the text editor of a block, are marked. Marketing Cloud removes the one and stores the other as plain text, and still says the save worked.
- **Tidy code with one click:** the **{ }** button or **Shift+Alt+F**, and **Ctrl+S** saves.
- **Readable keys instead of random ones:** new automations, activities, data extensions, journeys, API events, sender profiles, send classifications, file locations, roles and users get a key made from their name, such as `Welcome_series`.
- **No more "New Journey - 18 November…":** Journey Builder asks you for a real name before a new journey is saved.
- **A calendar of all automations:** a new **Calendar** button in Automation Studio shows every scheduled automation by day, week or month: what ran, what failed and what comes next. **All business units** counts the runs of every business unit you can open and estimates how many automation runs a year that makes.
- **How often an automation runs, and when next:** Automation Studio's list says it under each scheduled automation. Before, it only said when the automation ran last.
- **Who gets an email when an automation fails:** Automation Studio's list shows it with a small symbol, and you can change the addresses of many automations at once.
- **Dates and times in your own time zone:** lists that show US Central time, your computer's time zone or the American way of writing now follow your Marketing Cloud user.
- **Roles and business units for several users at once:** add or remove people on the page of a role or a business unit, with a preview first.
- **Transactional SMS, push and OTT messages in a list:** a new entry in the Mobile Studio menu shows them, and lets you create, change and delete them. Transactional emails are there too, to look at only. Marketing Cloud itself has no place for this.
- **The Audit Trail on screen:** a new entry **Audit Trail** in your user menu, below **Setup**, lists what was changed in the account and who signed in. Marketing Cloud records this but has no screen for it.
- **Business rules on screen:** a new entry **Business Rules & Settings** in your user menu lists the switches and limits of your account, such as which features are on, in plain words. Marketing Cloud has no screen for them.
- **Settings of all business units side by side:** the same panel, or a button on Marketing Cloud's Security Settings, Login IP Allowlist or Account Settings page, compares session, login and password settings, the Login IP Allowlist and the Account Settings of every business unit you can open. Marketing Cloud shows them one business unit at a time.
- **Old or expiring API integrations stand out:** in Setup's list of installed packages, the last auth call and the date the client secret expires are coloured green, orange or red. An expired secret gets an alert sign.
- **Users at a glance:** in Setup's list of users, an old last login is coloured, a user without multi-factor authentication (MFA) is marked, and disabled users are greyed out.
- **Delete in Mobile Studio:** MobileConnect and MobilePush get what they lack, a way to delete one message or many, after a question that names each of them.
- **Links to a Content Builder asset:** the address shows which asset is open, and in which business unit, so you can send it to a coworker who also has the extension. In another business unit, the link offers to switch first.
- **Links to the extension's own windows:** send a coworker straight to the calendar, the Audit Trail, the business rules or the transactional messages.
- **Back to the list from the menu:** in Setup, a click on Roles, Users or Business Units now also leads back to the list while one of them is open.
- **Links into Setup:** the address in the browser now shows which role, user or business unit is open, so you can send it to a coworker who also has the extension.
- **Links into Email Studio:** the same for data extensions and lists, and for folders of data extensions, lists, groups and data filters.
- **Links into Contact Builder:** the address in the browser now follows what you open in Contact Builder, so you can copy it and send it. Such a link also works for a coworker without the extension.
- **A wider menu in Email Studio:** drag the right edge of the folder menu to make it wider or narrower. The width is remembered, and hiding the menu got a clearer button.
- **Jump between the data extensions of a folder:** in Email Studio, click the name of an open data extension in the path above it to list the others of its folder. Pick one and it opens.
- **The right folder when you copy a data extension:** in Email Studio, the **Copy** dialog of an open data extension or list starts with the folder of the original selected.
- **Retention and synchronization explained:** in Email Studio, an open data extension shows its retention, which Email Studio hides; in Email Studio and Contact Builder, a synchronized one says what Marketing Cloud Connect means for it.
- **Fresh records and count in Contact Builder:** a data extension opened again shows its current record count, and a **Reload** button on its Records tab reads the rows and the count again.
- **Search data extension records on every field:** in Contact Builder, the search above the records of a data extension works on any field, also when the data extension has no primary key.
- **Preview and Test with the right row, fast:** in Content Builder, the picker of Preview and Test lists the newest rows of a data extension first and searches any of its fields, not only the subscriber key.
- **Small fixes for everyday annoyances:** select all scopes of an installed package, and a pasted name or key that Marketing Cloud would ignore is used.
- **Marketing Cloud Next:** the same help for AMPscript and for Handlebars in the content editor.
- **Private:** nothing is collected and nothing leaves Marketing Cloud.

## Features

Everything below works on its own after installing; there is nothing to set up. A few things can be switched under [Options](#options).

### In your language

- **Everything the extension writes is in the language of your Marketing Cloud user:** English, German, Spanish, French, Italian, Japanese or Portuguese. This covers labels, buttons, notes, questions, mouse-overs, the options page and the mouse-over of the extension's icon.
- **No setting needed.** The extension follows the language set in your Marketing Cloud user (Culture Code). Change it there, and the extension changes with it.
- **Other languages show English,** the same as Marketing Cloud itself, which shows its interface in English for every other language.
- **The options page** uses the language of the Marketing Cloud tab you opened last.
- **Names stay in English** in every language: "SFMC UX Tools", Business Rules, and the types of items in Marketing Cloud, such as Data Extension, Journey or Asset.
- **The translations were made with AI,** not by native speakers. If a text sounds wrong, please [open an issue](https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/issues) with the language, the text and a better wording.

### Where it works

Every section below starts with the platforms it works on: [![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement) for Marketing Cloud Engagement, [![Next](images/badge-next.svg)](#marketing-cloud-next) for Marketing Cloud Next.

#### Marketing Cloud ![Engagement](images/badge-engagement.svg)

- **Content Builder**: the code view of emails, templates and content blocks, and new content blocks and emails for [readable keys](#readable-keys).
- **Content Builder, the Content tab of a free form block and a text block**: the warning for [a tag typed into the text editor](#mistakes-are-underlined).
- **Content Builder, opened from the Marketing Cloud menu**: the address of the page, for [links to an asset](#links-to-a-content-builder-asset).
- **Content Builder, Preview and Test**: the picker of a data extension, for [newest rows first and a search on every field](#preview-and-test-newest-rows-first-and-a-search-on-every-field).
- **Email Studio, opened from the Marketing Cloud menu**: the address of the page, for [links into Email Studio](#links-into-email-studio).
- **Contact Builder, opened from the Marketing Cloud menu**: the address of the page, for [links into Contact Builder](#links-into-contact-builder).
- **Email Studio and CloudPages**: both open Content Builder's code view, so everything said about Content Builder applies there too.
- **CloudPages code resources**: files of one kind, such as JavaScript, CSS, JSON, XML, RSS or text.
- **Automation Studio, script activity**: its code editor gets everything Content Builder's editor gets, unless a section says otherwise.
- **Automation Studio, SQL query activity**: theme, tidying up and [mistakes underlined](#mistakes-are-underlined) while you type. There are no suggestions or explanations for SQL.
- **Automation Studio**: new automations and the dialogs that create an activity, for [readable keys](#readable-keys).
- **Automation Studio**: the list of automations, for [how often each one runs and when next](#automation-studio-how-often-an-automation-runs-and-when-next), for [who gets an email about a run](#automation-studio-who-gets-an-email-about-a-run), for [pausing, activating or deleting several at once](#automation-studio-pause-activate-or-delete-several-automations), and the button for the [calendar of all schedules](#automation-studio-a-calendar-of-all-schedules).
- **Automation Studio, Contact Builder, Email Studio, Journey Builder, CloudPages and MobileConnect**: lists and pages with dates, for [your own time zone and way of writing](#dates-and-times-in-your-own-time-zone).
- **Contact Builder and Email Studio**: the dialogs that create a data extension, for readable keys.
- **Email Studio**: the dialog that copies a data extension or a list, for readable keys and for [the folder of the original](#copy-a-data-extension-into-the-folder-it-came-from).
- **Contact Builder**: the **Records** tab of a data extension, for the [search on every field](#search-the-records-of-a-data-extension-on-every-field).
- **Contact Builder**: an open data extension, for [fresh records and count](#fresh-records-and-count-in-contact-builder).
- **Email Studio**: the dialog that saves a data filter, for readable keys.
- **Email Studio**: the page that creates a triggered send, for readable keys.
- **Email Studio**: the menu on the left, for [a wider menu](#a-wider-menu-in-email-studio).
- **Email Studio**: an open data extension, for [the other data extensions of its folder](#jump-between-the-data-extensions-of-a-folder).
- **Contact Builder and Email Studio**: an open data extension, for [its retention and synchronization](#retention-and-synchronization-of-a-data-extension).
- **Journey Builder**: new journeys and their API events, for readable keys and for [a real name before saving](#journey-builder-a-real-name-before-saving).
- **Setup**: the pages for a new sender profile, send classification, delivery profile, file location, role or user, for readable keys.
- **Read-only editors**, such as the summary step of an activity, get colours, explanations and underlines, but no suggestions and no fixes.
- **Setup → Installed Packages**: the dialog with the list of scopes, and the list of packages, for [Last Auth Call and Client Secret Expires in colour](#installed-packages-see-at-a-glance-which-api-integrations-are-old-or-expiring).
- **Setup → Users**: the list of users, for [Last Login, MFA and disabled users at a glance](#users-see-at-a-glance-who-has-not-logged-in-for-a-while).
- **Setup → Roles and Business Units**: who has a role and who is in a business unit, for [adding and removing several users](#roles-and-business-units-add-and-remove-several-users).
- **Setup → Security Settings, Login IP Allowlist and Account Settings**: the button **Compare business units**, for [the settings of all business units](#settings-all-business-units-side-by-side).
- **The Mobile Studio menu** at the top of Marketing Cloud: the entry for [transactional messages](#transactional-messages-sms-push-and-ott).
- **The user menu** at the top right of Marketing Cloud: the entries for [the Audit Trail](#audit-trail-changes-and-sign-ins) and **Business Rules & Settings**, with [the business rules](#business-rules-switches-and-limits) and [the settings of all business units](#settings-all-business-units-side-by-side).
- **MobileConnect and MobilePush**: the list of messages in both, and the page of a message in MobileConnect, for [deleting messages](#delete-in-mobile-studio).

#### Marketing Cloud ![Next](images/badge-next.svg)

- **CMS content editor**: the code of an email made with **Create with HTML**, and the **HTML** component in emails, landing pages and the content blocks for both. It gets [suggestions](#suggestions-while-you-type), [explanations](#explanations-when-you-point-at-code), [help with a function's inputs](#help-with-a-functions-inputs), [underlined mistakes](#mistakes-are-underlined) with [fixes](#one-click-fixes) and [tidying up](#tidy-up-your-code-formatting), all for AMPscript.
- **Handlebars too:** inside `{{ }}` the extension suggests, explains and checks the Handlebars helpers of Marketing Cloud Next, as it does AMPscript.
- **Left to Salesforce:** the colours. The extension adds no theme and no formatting on save there.

### Colours in the code editor

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

![A code editor with made-up AMPscript, HTML and server-side JavaScript in colour: keywords, functions, variables, texts and comments each have their own colour](images/colours.png)

Marketing Cloud colours HTML but shows AMPscript as plain black text. The extension colours it, which makes code much easier to read.

- **AMPscript** gets colours for keywords, functions, variables, texts, numbers and comments. This covers `%%[ ... ]%%` blocks, `%%= ... =%%` expressions and AMPscript inside a script tag.
- **Personalisation strings** such as `%%emailaddr%%` are coloured too.
- **Server-side JavaScript (SSJS)**: Marketing Cloud's own names, such as `Platform`, `DataExtension` and `Write()`, get a colour of their own, so they stand out from ordinary JavaScript.
- **CloudPages code resources**: Marketing Cloud shows them without colours. JavaScript, CSS, JSON, XML and RSS resources are now coloured as what they are, and AMPscript or SSJS inside them is coloured as well.
- **Only the colours change.** Your content stays exactly as you wrote it.
- **One limit:** a script tag is only recognised if its opening tag fits on one line.

### Light and dark theme

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

![The same made-up code in the dark theme: light text and colours on a dark background](images/theme-dark.png)

- The editor follows your computer: dark if your computer is in dark mode, light otherwise. It switches along when your computer does.
- You can fix it to **Light Modern** or **Dark Modern** in the options. These are the colour schemes of the code editor Visual Studio Code.
- The theme covers the whole editor: background, line numbers, selection and all code.
- It replaces the themes from Marketing Cloud's own menu.
- The SQL query activity follows the theme too and keeps Marketing Cloud's colours for SQL.

### Suggestions while you type

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement) [![Next](images/badge-next.svg)](#marketing-cloud-next)

![Animation: while "SET @lastName = Look" is typed, a list offers Lookup, LookupOrderedRows, LookupRows and more, each with a short description; Lookup is picked and a box shows what it needs](images/completion.gif)

While you type code, a small list offers what fits. Pick an entry and it is written for you.

- **Open the list at any time** with **Ctrl+Space**.
- **AMPscript**: functions, keywords, personalisation strings and the variables you already use in the same content.
- **SSJS**: Marketing Cloud's functions and objects, the JavaScript functions that really work in Marketing Cloud, and the functions you wrote yourself in the same content.
- **Find a function by any part of its name**: `Loo` finds `Platform.Function.Lookup`, and so does `Platform.Function.Loo`.
- **One step at a time**: typing `plat` offers `Platform`; after `Platform.` you see what is inside it, and so on. Upper and lower case do not matter.
- **After a dot**, you get what belongs to the thing in front of it. For example, after a variable that holds a data extension you get `Rows`, and after that `Add`, `Retrieve` and so on.
- **JavaScript for the browser** (any other script tag, and JavaScript code resources of CloudPages): the names used in your browser scripts and the usual JavaScript words. Marketing Cloud's server-side names are kept out, because they do not work there.
- **Picking a function** writes its name and the opening bracket. Nothing is written unless you pick it.
- **In AMPscript**, the list stays away inside texts and comments and in plain HTML.
- **Keys in the list**: the arrow keys move, **Enter** or **Tab** picks, **Esc** closes. In the script activity, **Page Up**, **Page Down**, **Home** and **End** work as well.
- **Not covered yet**: in browser scripts, what belongs to a value, such as the functions of `document`.
- **In Marketing Cloud Next**: every AMPscript function, also the ones the editor leaves out. While you type a function name inside `%%[ ]%%` or `%%= =%%`, and on **Ctrl+Space** there, the extension suggests all 64 AMPscript functions Marketing Cloud Next has.
    - The editor's own list only opens at the moment you type `%%=` or `%%[`. While it is open, ours stays away.
    - **Handlebars helpers:** inside `{{ }}`, while you type a name and on **Ctrl+Space**, the extension suggests the helpers Marketing Cloud Next has. Picking one writes its name and a blank.
        - After `{{#` only helpers that open a block are offered, such as `if` and `each`. Picked without the `#`, such a helper brings it along.
        - Nothing is offered where no helper goes: after `{{/`, `{{>` and `{{!`, and where a field stands, as after the helper in `{{uppercase …}}`.
        - While the editor's own list is open, ours stays away here too.
    - The editor's own list offers 37 AMPscript functions. These 27 are missing from it; with the extension you get them suggested, explained and with help for their inputs: `Base64Decode`, `Base64Encode`, `BeginImpressionRegion`, `BuildRowSetFromString`, `BuildRowSetFromXML`, `Char`, `ClaimRow`, `ClaimRowValue`, `ContentBlockByID`, `ContentBlockByKey`, `ContentBlockByName`, `DatePart`, `Domain`, `EndImpressionRegion`, `GUID`, `IsEmailAddress`, `IsNullDefault`, `MD5`, `RaiseError`, `RegExMatch`, `ReplaceList`, `RetrieveSalesforceObjects`, `SHA1`, `SHA256`, `SHA512`, `StringToHex`, `URLEncode`.
    - Counted in the editor of an email content block in November 2026; Salesforce may add to its lists at any time.

### Explanations when you point at code

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement) [![Next](images/badge-next.svg)](#marketing-cloud-next)

![Animation: the mouse comes to rest on the function AttributeValue and a box opens that explains it, with its input, a link to sfmc.guide, an example and whether Marketing Cloud Next has it](images/hover.gif)

- **Rest the mouse** on an AMPscript function, keyword or variable, or on one of Marketing Cloud's SSJS functions. A box explains what it does, what you have to give it, what you get back, shows an example and links to the full documentation.
- **One link, to the page that fits:** for AMPscript the box links the function's page on sfmc.guide, for Engagement or for Next, matching the Marketing Cloud you are in. Where sfmc.guide has no Engagement page yet, it links ampscript.guide. For SSJS the box links ssjs.guide.
- **Your own SSJS code is explained too**: point at one of your variables or functions and the box says what it is.
- **You can move the mouse into the box** to scroll it or click a link.
- Nothing is shown inside browser scripts.
- **In Marketing Cloud Next**: every AMPscript function Marketing Cloud Next has is explained.
    - The editor explains 41 functions itself, in one sentence each. While the mouse is on AMPscript, the extension hides that box and shows its own, so you never get two explanations at once. On a Handlebars helper it is the same: our box explains the helper, with its inputs and an example, and says where Marketing Cloud Next behaves differently from Salesforce's documentation. On a field inside `{{ }}`, which only the editor knows, the editor's box stays.
    - 23 functions that came with API version 68 get no explanation from the editor at all. For those, ours is the only one: `Base64Decode`, `Base64Encode`, `BeginImpressionRegion`, `BuildRowSetFromString`, `BuildRowSetFromXML`, `Char`, `ClaimRow`, `ClaimRowValue`, `DatePart`, `Domain`, `EndImpressionRegion`, `GUID`, `IsEmailAddress`, `IsNullDefault`, `LookupOrderedRows`, `LookupRows`, `MD5`, `RegExMatch`, `SHA1`, `SHA256`, `SHA512`, `StringToHex`, `URLEncode`.

### Which box is the extension's

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement) [![Next](images/badge-next.svg)](#marketing-cloud-next)

- Every box of the extension, such as an explanation or the help for a function's inputs, has its small icon in the top right corner.
- Marketing Cloud's own boxes have none, so you always know who is speaking.
- In Marketing Cloud Next, the extension's list of suggestions has the icon in its corner too.
- Rest the mouse on the icon, here and wherever else the extension shows it in Marketing Cloud, to read in one sentence what the extension added or changed at that place.

### Help with a function's inputs

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement) [![Next](images/badge-next.svg)](#marketing-cloud-next)

![Animation: while DateAdd( is typed, a box above the line lists its three inputs and marks the one being typed, with a sentence about it](images/signature.gif)

- While your cursor is inside the brackets of a function, a box above the line lists the inputs the function expects and marks the one you are typing.
- It also works when you click into a call that is already written.
- It works for AMPscript functions, Marketing Cloud's SSJS functions and your own SSJS functions.
- **Esc** closes it.
- **In Marketing Cloud Next**: for every AMPscript function.

### Mistakes are underlined

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement) [![Next](images/badge-next.svg)](#marketing-cloud-next)

![A misspelt function, ProperCse, is underlined in red; the box above it says that AMPscript has no such function](images/diagnostics.png)

The extension checks your AMPscript and SSJS while you type.

- **Red** means it will not work. **Yellow** is a warning.
- **Rest the mouse on an underline** to read what is wrong, with a link to more information.
- **AMPscript**: unknown functions, too few or too many inputs, blocks and `IF` statements that are never closed, and more.
- **SSJS**: modern JavaScript that Marketing Cloud does not understand (`let`, arrow functions, …), functions Marketing Cloud does not have, a missing `Platform.Load`, and more.
- **SSJS, deeper checks**: mistakes in how you use Marketing Cloud's objects or your own code, such as a misspelt function name (`de.Rowz`).
- **Script activity**: a mark next to the line number shows where a problem is. Rest the mouse on the mark to read all problems of that line in the same box.
- **Fixed in the script activity:** Marketing Cloud's own check marked the `<script runat="server">` tag as an error although it is correct. That false error is gone. **Validate Syntax** still asks Marketing Cloud as before.
- **SQL query activity**: your query is checked while you type, without a click on **Validate Syntax**.

    ![The SQL query activity in Automation Studio: an unknown field is underlined in red, a box under the mouse says the column name is invalid, and "1 error" is shown next to the { } button instead of Validate Syntax](images/sql-check.png)

    - **A status tells you the result:** next to the **{ }** button, marked with the extension's icon, you read **Checking…**, **No problems found**, or how many errors and hints there are, such as **2 errors, 1 hint**. It is always about the text that is in the editor right now, and it is empty while the query is empty.
    - **The Validate Syntax button is hidden while there is a query:** the status says what a click on it would say, so the button is not needed. While the query is empty, nothing is checked and the button stays.
    - **When the button comes back:** if Marketing Cloud gives no answer, the status says **Could not check** and **Validate Syntax** is shown again, so you can always check by hand. The extension tries again the next time you type.
    - **What is found:** mistakes in the SQL itself, a data extension or data view that does not exist, and a field that does not exist in it.
    - **Who checks:** Marketing Cloud itself. The extension sends the query to the same check that the **Validate Syntax** button uses, a moment after you stop typing, and nowhere else.
    - **Where you see it:** a mark next to the line number, and an underline on a wrong name wherever it stands in the query.
    - **How you read the message:** rest the mouse on the underline or on the mark. The message opens in the extension's box, right at that place, like the box for a mistake in the script activity.
    - **Hints too:** Marketing Cloud's hints, such as a missing `WHERE`, are shown in yellow at the place they name.
    - **One wrong field at a time:** Marketing Cloud names only one unknown field per check. Fix it and the next one shows up.
    - **When Marketing Cloud does not say where:** the mark is at the start of the query.

- **A `<script>` that will be lost** (Content Builder): Marketing Cloud removes JavaScript for the browser from emails, email templates and content blocks when it saves them, and still says the save worked. The extension underlines the opening `<script>` tag.

    ![A made-up email in the code view: the opening <script> tag of a script for the browser is underlined in red, and the box above it says that Marketing Cloud removes this script, tag and content, when you save, that the editor may still show it afterwards, and that runat="server" may be missing](images/lost-script.png)

    - **Red** in an email and an email template, also in a block you edit inside an email.
    - **Yellow** in a content block on its own: it may have been meant for a CloudPage, but the block loses the script when it is saved all the same.
    - **Not marked:** server-side scripts (`<script runat="server">`), AMPscript, and everything in CloudPages, which keeps such scripts.
    - **Good to know:** after the save the editor may still show the tag although the stored content no longer has it. If you meant server-side JavaScript, add `runat="server"` to the tag.

- **A tag typed into the text editor** (Content Builder): the **Content** tab of a free form block and a text block is a text editor. A tag typed there, such as `<script>` or `<div>`, is saved as plain text: readers see it as written, and code in it never runs.

    ![The Content tab of a made-up free form block: a note above the text editor says that "<script>" and one more look like HTML tags, are saved as plain text and belong in the HTML Editor tab; in the text, the typed <script> and </script> are underlined in yellow](images/rich-text.png)

    - **Yellow underline** on every piece of text that looks like an HTML tag.
    - **A note above the editor** says what happens and that HTML and code belong in the HTML Editor tab of the block.
    - **Not marked:** formatting made with the editor's buttons, comparisons such as `a < b`, and AMPscript in `%%[ ]%%` and `%%= =%%`.
    - **Only a warning:** saving works as before.

- **Not covered**: what is inside a browser script is not checked, and there is no list of all problems yet.
- **In Marketing Cloud Next**: AMPscript that Marketing Cloud Next does not support is underlined, such as a function that only Engagement has, and so is server-side JavaScript. Point at the underline to read why.
    - **Handlebars too:** a helper that Marketing Cloud Next does not have, and a helper written in the wrong case (`properCase` instead of `propercase`), are underlined. So are a block closed with the wrong name, a block that is never closed, and an expression without its `}}`.

        ![The HTML component of Marketing Cloud Next's content editor with made-up Handlebars: the closing tag {{/each}} is underlined in red, and the box above it says that it does not close {{#if}} from line 1 and that {{/if}} is expected; on the next line, {{properCase FirstName}} is underlined in yellow](images/next-handlebars.png)

### One-click fixes

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement) [![Next](images/badge-next.svg)](#marketing-cloud-next)

![A comment written with // in AMPscript is underlined in yellow; the box above it explains why and offers the button "Convert to AMPscript block comment"](images/quick-fix.png)

- Where the extension knows a remedy, the box of a problem offers it as a button.
- **Ctrl+.** (**Cmd+.** on a Mac) opens the fixes for the problem at your cursor. **Enter** applies the first one, **Esc** closes the box.
- **Ctrl+Z** undoes a fix in one step.
- **In Marketing Cloud Next**: the same, for the AMPscript mistakes the extension underlines there. A Handlebars helper in the wrong case is corrected with one click, also in the closing tag of its block.

### Jump to where something is defined

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

- Hold **Ctrl** (**Cmd** on a Mac) and click a name from your own SSJS code. The cursor jumps to the place where it is defined.
- Works for your functions, variables and the parts of your own objects, within the same content.
- Does not work for Marketing Cloud's own names or for AMPscript.

### Tidy up your code (formatting)

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement) [![Next](images/badge-next.svg)](#marketing-cloud-next)

![Made-up code before and after a click on { }: first crammed onto a few long lines, then neatly indented, one statement and one HTML tag per line](images/format.png)

- Click the **{ }** button in the editor's toolbar, or press **Shift+Alt+F**. The whole content is tidied: indentation, line breaks and spacing.
- Covers AMPscript, SSJS, HTML, CSS and browser JavaScript.
- **Ctrl+Z** undoes it in one step.
- **Only the text in the editor changes.** Nothing is saved until you save.
- AMPscript that contains a mistake is left exactly as written; the rest is tidied.
- It always tidies the whole content, not just a selection.
- **Script activity and SQL query activity**: the **{ }** button sits next to **Validate Syntax**; in the SQL query activity, where that button is hidden, it sits next to the [status of the check](#mistakes-are-underlined). A query is tidied as SQL.
- **CloudPages code resources**: JavaScript, CSS and JSON resources are tidied. A resource that mixes its own code with AMPscript or SSJS is left as it is, so nothing gets rearranged by mistake. XML, RSS and text resources have no **{ }** button.
- **Format on save** (an option, off by default): your code is tidied automatically each time you save. In the script activity and the SQL query activity this happens when you click **Next**. It does not apply to CloudPages code resources, because their Save and Publish buttons sit outside the editor.
- **In Marketing Cloud Next**: **Shift+Alt+F** tidies the code; there is no **{ }** button and no format on save. One **Ctrl+Z** takes it back.

### Save with Ctrl+S

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

- **Ctrl+S** (**Cmd+S** on a Mac) in the code view of Content Builder saves your content, just like Marketing Cloud's **Save** button.
- Without the extension, that key opens the browser's "save this page" window instead.
- **Saves what you see:** Content Builder takes over a change from the editor only about half a second after it was made. The save waits until Content Builder has the code the editor shows, so a save right after typing, or right after tidying with format on save, keeps your last change. If Content Builder gives no sign for three seconds, the save goes through anyway.
- Content Builder only: the activities of Automation Studio save at the end of their wizard.

### The browser's right-click menu in the code editor

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

- A right-click in the code editor opens your browser's normal menu (copy, paste, spell check, …) instead of the menu Marketing Cloud draws over your code.
- The gear button below the editor, which opens that same Marketing Cloud menu, is hidden.
- You can get Marketing Cloud's menu and the gear button back in the options.

### Readable keys

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

When you create something and leave its **External Key** empty, Marketing Cloud invents a random one such as `77E29FD6-6E4B-42EB-AA34-E4D6F91DCCCD`. With the extension, the key is filled in from the name while you type it: `Welcome series - step 2` becomes `Welcome_series_-_step_2`.

![Animation: in the dialog of a new script activity, the name "Nightly import: Café & Bäckerei #2" is typed, and the External Key below it fills in by itself as "Nightly_import_Cafe_Backerei_2"](images/readable-keys.gif)

Where it works:

- **Automation Studio**: the dialogs that create an **SQL query**, **script**, **filter**, **import**, **data extract**, **file transfer** or **Contact to Business Unit Mapping** activity.
- **Automation Studio**: a new **automation**. Its key is on the **Summary** tab and in the **Save Automation** dialog, which appears when you save an automation that has no name yet.
- **Contact Builder**: the dialog that creates a **data extension**.
- **Email Studio**: the dialog that creates a **data extension**.
- **Email Studio**: the **Copy** dialog of an open **data extension** or **list** (the copy button at the top right). The copy gets a key made from the name you give it. That dialog allows keys of up to 36 characters, so a long name is cut.
- **Email Studio**: the page that creates a **triggered send** (Interactions → Triggered Emails → Create).
- **Email Studio**: the dialog that saves a new **data filter** (Subscribers → Data Filters → Create, then Save). It is the same dialog for a filter on profile attributes and for one on a data extension. If the dialog answers **Error: Internal server error**, the key is most likely used by another data filter already: change the key and save again.
- **Content Builder**: a new **content block** and a new **email message**. See below.
- **Setup**: the pages that create a **sender profile**, a **send classification**, a **delivery profile**, a **file location**, a **role** or a **user**. A user's key is made from the **username** (the login), not from the person's name, and keeps its dots and its `@`. If a password manager puts a saved login into the External Key field of a new user, the extension replaces it with the key made from the username.
- **Journey Builder**: a new **journey** of any kind (multi-step, single send, transactional), a new **API event**, and the key a **transactional journey** asks for. See below.

In Journey Builder:

- **Journeys have no key field at all.** Journey Builder makes up a random key when you save a new journey, and the key of a journey can never be changed afterwards. With the extension, the journey is saved with a key made from its name instead.
- **You can see and change the key before you save.** The details below the journey's name (Description, Status, Version, …) get a **Key** field. It opens by itself for a new journey, shows the key made from the name, and follows the name while you type. Type your own key there if you want another one.

    ![The header of a new journey named "Spring Sale – Café Newsletter"; its details below the name are open and show, next to Description, a Key field with "Spring_Sale_Cafe_Newsletter"](images/journey-key.png)

- **You can read the key of a saved journey.** Once the journey is saved, the same place shows its key as text. Click it to mark the whole key, then copy it. Open the details with the small arrow next to the journey's name. This also works with readable keys switched off.
- **API events show their key but do not let you change it.** With the extension, the **Event Definition Key** of a new API event is a field you can type in, with the same look as the **Activity Name** field next to it. It starts with a key made from the event's name.
- **Transactional journeys ask for an Event Definition Key.** The extension fills it in from the journey's name. You can change it before you save.
- **A key that is already used gets a number.** If another journey or event already has the key, yours gets `_2`, `_3` and so on. This matters: Marketing Cloud does not refuse a second journey with the same key, it quietly turns it into a new version of the first one.
- **Journeys and events that already exist are never touched**, and neither is a new version of a journey.
- **Other kinds of entry events** (data extension, CloudPages, Salesforce data, …) keep the key Journey Builder gives them.

In Content Builder:

- **Content blocks ask for a name when you save them the first time.** That dialog has a **Customer Key** field, which the extension fills from the name while you type.
- **Email messages have no key field.** Marketing Cloud gives a new email a random key. With the extension, the email is saved with a key made from its name instead. This covers all three kinds: HTML, template-based and text only.
- **A key that is already used gets a number.** Marketing Cloud refuses a second piece of content with the same key. So if the key is taken, yours gets `_2`, `_3` and so on, for emails and for blocks whose key came from the name.
- **A key you typed yourself for a block is sent as you typed it.** If it is taken, Marketing Cloud tells you.
- **Keys of content are at most 36 characters long**, so a long name is cut.
- **Emails and blocks that already exist are never touched.**
- **Everything else you can create there** (templates, images, uploads, mobile and chat messages) keeps the key Marketing Cloud gives it.

How the key is built:

- Spaces become underscores.
- Accents are removed: `ö` becomes `o`.
- Only the letters A to Z, digits, underscores and hyphens are kept. Everything else, including dots, is left out. The one exception is the key of a new user, which keeps dots and `@`.
- The key is shortened to the length the field allows.
- A name with none of these characters, for example one in Japanese, gives no key. Marketing Cloud then uses a random one, as before.

Good to know:

- **Your own key wins.** As soon as you type a key yourself, the extension leaves it alone. Empty the field and it follows the name again.
- **Only for new things.** If a dialog opens with a key, because you are editing something that exists, that key is never changed. A new automation's key follows its name only until the automation is saved.
- **Nothing is saved for you.** The extension only fills the field, or in Journey Builder the key that is sent when you save. In the dialogs, Marketing Cloud tells you when you finish if the key is already in use.
- **Longer keys for data extensions:** Contact Builder's dialog stops the key at 36 characters, although Marketing Cloud accepts 200. The extension lets you use all 200.
- You can switch readable keys off in the options.

### Dates and times in your own time zone

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Marketing Cloud shows many dates in another time zone than yours, or always the American way. Your own settings are under **Cloud Preferences**. The extension writes the dates accordingly.

![Contact Builder's list of data extensions in a made-up folder Newsletters for a user in the time zone of Central Europe: the summer dates are an hour later than Marketing Cloud wrote them, such as 24/07/2026, 13:41, the winter dates such as 10/12/2026, 9:15 stay as they are, and the box under the mouse at 01/06/2026, 0:30 says that Marketing Cloud wrote 31/05/2026, 23:30](images/dates-corrected.png)

- **Wrong times are corrected:**
    - **Contact Builder:** the list of data extensions and the properties of one are an hour off for dates in the other half of the year (summer time or winter time).
    - **Email Studio, Recent Items:** Marketing Cloud shows US Central time. You now see your own.
    - **Journey Builder, list of journeys:** **Last Modified** follows the time zone of your computer. It now follows your Marketing Cloud user.
    - **Automation Studio, Activities:** created and modified follow the time zone of your computer and are always written the American way. Both now follow your Marketing Cloud user.
- **Right times are written your way:** Automation Studio's **History**, the dates on an automation's own page, **Modified** in CloudPages and **Last Updated** in MobileConnect.
- **Point at a date** to read what Marketing Cloud wrote.
- **A date that is already right says so:** point at it and the mouse-over tells you that the extension checked it. A date without any mouse-over from the extension could not be checked.
- **No guessing:** if the extension is not sure which moment a date stands for, it leaves the date alone.
- **Your data is never touched:** dates inside the records of a data extension stay as they are.
- **After you change the time zone of your user,** reload Marketing Cloud.

### Journey Builder: a real name before saving

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Every new journey starts with a name like "New Journey - 18 November 2026 at 11.03". It is easy to save it that way by accident, and the name is also handed on to the journey's API event.

![After a click on Save, the name "New Journey - 20 November 2026 at 10.30" is an open field with the name selected, and a message below it says: give the journey a name of its own before you save it](images/journey-name.png)

- **Save is held back** while the journey still has that made-up name. The name field opens with the old name selected, so you can type the new one right away.
- This applies to **Save**, **Validate**, **Test** and **Activate**.
- As soon as the journey has a name of its own, saving works as usual.
- Journeys that already exist are not affected.
- You can switch this check off in the options.

### Fixed: pasting a name or key with the mouse

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

In Contact Builder's dialog for a new data extension, Marketing Cloud ignores text that you paste with the mouse (right-click → **Paste**) or drag into the field. The field shows your text, but it is not used.

- **Pasted key:** without the extension, your data extension gets a random key instead of the one you pasted. With the extension, your key is used.
- **Pasted name:** the same fix applies to the name field.
- **Always on.** This fix has no switch and also works when readable keys are switched off.
- Pasting with **Ctrl+V** was never affected.

### Fixed: an automation's name is kept when you click Save

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

In Automation Studio you name a new automation in the small field at the top left. That field has its own **Done** and **Cancel** buttons.

- **Without the extension:** if you type a name and click anywhere else, for example on **Save**, Marketing Cloud throws the name away. The "Save Automation" window then tells you that the automation has no name.
- **With the extension:** a click anywhere else keeps the name you typed, as if you had clicked **Done** first.
- **Cancel** still drops what you typed.
- **Always on.** This fix has no switch.

### Automation Studio: how often an automation runs, and when next

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Automation Studio's list says when each automation ran last. How often it runs and when it runs next is only shown on each automation's own page.

![Automation Studio's list with six made-up automations; under each description a line says how often it runs and when next, such as Daily at 7:00 AM · next Dec 17, 2026, 7:00 AM, Every hour, Every 5 minutes, Paused · Weekly on Mon at 8:00 AM and Once · next Dec 31, 2026, 10:00 AM; a file drop automation without a schedule has no line](images/automation-schedule.png)

- **One more line per automation:** under the description of every scheduled automation, the list now says how often it runs and when it runs next, for example **Every hour · next Dec 14, 2026 12:30 AM** or **Every 2 weeks on Mon, Thu at 3:00 PM · next Dec 14, 2026 3:00 PM**.
- **Paused schedules** start with **Paused** and show no next run, for example **Paused · Daily at 6:15 AM**.
- **Schedules that run only once** say **Once** and the date and time.
- **Automations without a schedule** get no line.
- **The next run is Marketing Cloud's own:** it is the time Marketing Cloud itself has planned, not a calculation of the extension.
- **Times are in your Marketing Cloud time zone,** the same as the column **Last Run** beside it, also when the schedule was set up in another time zone.
- **Days of the week follow your time zone too:** a schedule set to Monday 11:00 PM in New York reads **Weekly on Tue at 5:00 AM** for a user in Berlin. A day of the month is named as the schedule has it, with a note when your calendar is a day off at that time.
- **Dates and times are written the way your Marketing Cloud user is set up,** for example **14 Dec 2026, 18:03** for English (United Kingdom). Automation Studio itself always writes them the American way (**Dec 14, 2026 6:03 PM**), whatever your setting.
- **The column Last Run is rewritten the same way,** so that both dates in a row read alike. Only the way of writing changes: the column already shows your Marketing Cloud time zone. Point at a date to read what Marketing Cloud wrote.
- **Point at the line** to read Marketing Cloud's own sentence about the schedule, the schedule's rule, its time zone and the time zone the times are shown in.
- **Stays when the list changes:** sorting, searching, filtering and paging keep the lines.
- **If a schedule is of a kind the extension does not know,** the line shows Marketing Cloud's own sentence instead of a guess.
- **Read only:** it reads each automation the list shows once, and again after you opened an automation and came back, the same way the automation's own page does. It changes nothing.

### Automation Studio: who gets an email about a run

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

An automation can send an email when it fails, skips a run or completes. Marketing Cloud shows who gets it only on each automation's own page, one by one.

![Automation Studio's list of made-up automations with a checkbox and two bells in front of each: red and green, only red, only green or both grey; above it Select all 14 shown, 2 selected, Edit notifications, Pause, Activate and Delete; the box under the mouse lists who gets an email about a runtime error or skipped run and about a completed run, with a note](images/automation-notifications.png)

![The window Edit notifications for four made-up automations: under Runtime Error or Skipped Run a row per address with in how many automations it is and the buttons Add to all 4 and Remove from all, oncall@example.com in green because the other three will get it, Remove all above the list, the field for a further address with Add, and the same for Run Completion](images/automation-notifications-form.png)

![The window Edit notifications before saving: for three made-up automations what they have now and what they will have, with oncall@example.com added to the error emails; Hourly_Sync_Demo under Already as wanted, Einstein_Scoring_Demo under Cannot be changed here because Marketing Cloud made it, and the button Change 3 automations](images/automation-notifications-preview.png)

- **See who gets an email:** a small symbol in front of each automation. It is two bells. The left bell is red with an exclamation mark when somebody gets an email about errors and skipped runs. The right bell is green with a tick when somebody gets one about completed runs. A grey bell means nobody does.
- **Point at the symbol** to read the addresses and notes.
- **Select automations** with the checkbox in front of each one, or all that the list shows with **Select all**. When the list changes, for example after a search, the selection is cleared.
- **Edit notifications** of all selected automations at once. For each of the two emails, the window lists every address that is in use, and in how many of the selected automations.
    - **Add to all** gives an address to the automations that do not have it yet.
    - **Remove from all** takes one address away, **Remove all** every address.
    - **A new address** is typed into the field below the list and goes to all selected automations.
    - **Undo** on a row takes your choice back. Rows that will change are green (added) or red and struck through (removed).
    - **A new note** can be written for everybody who gets the email.
- **Type or paste many addresses at once:** a comma, a semicolon, a space, Enter or a click outside the field ends an address. What is not an email address is marked.
- **See it before it is saved:** the window lists for each automation what it has now and what it will have. Nothing is saved before you confirm.
- **Each automation is checked twice:** it is read again right before it is changed, and after. If somebody else changed its notifications meanwhile, it is skipped.
- **It stops when something is unclear:** if an automation did not get what it should, the rest is left alone. **Stop after this automation** stops it yourself.
- **Undo** gives the automations their earlier notifications back, as long as the window is open.
- **Marketing Cloud's own automations,** such as those for Einstein, are never changed.
- **Only the open business unit:** the window shows its name. If you switch to another one meanwhile, nothing is changed.
- **Thanks to** [Yuliia Likhytska](https://www.linkedin.com/in/yuliia-likhytska) for the idea.

### Automation Studio: pause, activate or delete several automations

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Marketing Cloud lets you pause, activate or delete automations only one at a time.

![The window Pause before anything happens: three made-up automations will be paused, one is already paused, and three are left alone with their reason: no schedule, schedule ended, and made by Marketing Cloud; below it the button Pause 3 automations](images/automation-bulk-actions.png)

- **Three buttons** next to **Edit notifications**: **Pause**, **Activate** and **Delete**. They work on the automations you ticked in the list.
- **Pause** stops the schedules of the selected automations.
- **Activate** turns their schedules back on, as they are set. It does not set a new schedule.
- **Delete** deletes the selected automations. This cannot be undone.
- **See it first:** a window lists which automations will be paused, activated or deleted, which already are as wanted, and which are left alone and why. Nothing happens before you confirm.
- **Left alone on pause and activate:** automations without a schedule, such as those started by a file, and those whose schedule has ended.
- **Left alone on delete:** automations that are running, and those whose schedule or trigger is active. Pause them first. An automation in a state the extension does not know is left alone too.
- **Each automation is checked twice:** it is read again right before, and skipped if somebody changed it meanwhile. Afterwards the extension reads what Marketing Cloud holds now, and says “not known” when it cannot tell.
- **One that fails does not stop the others.** **Stop after this automation** stops the run yourself.
- **Marketing Cloud's own automations,** such as those for Einstein, are never touched.
- **Only the open business unit:** if you switch to another one meanwhile, the run stops.

### Automation Studio: a calendar of all schedules

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Automation Studio shows the schedule of one automation at a time. There is no place to see what runs when across all automations.

![The day view of the automation calendar for a made-up business unit on December 16, 2026: coloured runs of several automations, a failed run of Daily_Import_Demo with a red border, a dashed outline where an hourly run was expected but not found, the red line of now, the plan after it, and the striped blocks of Five_Minute_Feed_Demo, which runs every 5 minutes, marked with ⚠ and labelled with its 116 runs so far and its planned runs after now](images/automation-calendar-day.png)

![The month view of December 2026 with made-up automations: the three that run several times a day stand above the grid, each day lists up to three runs and +2 more, and two days carry a red 1 failed badge](images/automation-calendar-month.png)

- **A new button Calendar** next to **New Automation** opens a calendar over the page.
- **Every run is shown like a meeting,** for all automations of the business unit you are in that have a schedule.
- **Before now you see what really happened,** after now what is planned. On today a red line marks now.
- **Three views:** **Day**, **Week** and **Month**. The arrows move one day, week or month, **Today** jumps back, and the date field jumps to any date.
- **Day and week** show each run at its time of day. The name comes first, then the time. Automations that run at the same time stand side by side; a run with free space beside it is as wide as that space. An hour is tall enough to tell runs a few minutes apart from each other.
- **With more than 10 scheduled automations, day and week count the runs per start time** instead of drawing each automation, for example **12 runs**. The longer the bar, the more runs. Click a count: a panel on the right lists the automations, and a click there opens one. **⚠** marks a start time with more than 10 runs. Automations that run more often than once an hour are not counted, because they start all the time; they are named below the calendar. The month view still shows each automation.
- **Automations that run so often that their runs would touch** (for example every 5 minutes) are one tall striped block that says how often and how many times, for example **Import orders · Every 5 minutes (288×)**. The stripes say: many runs, not one long one.
- **A run that happened is as long as it really took,** at least one line of text so that it can be read. Point at it to read its start and its end to the second, and how long it took.
- **A run that is still to come is as long as the automation took on average so far.** Its hover says the average and over how many runs. An automation that never ran gets one line.
- **What differs from the plan is said:**
    - **Started late:** the hover says **Planned for 6:15 AM, started 6:22:10 AM** when the run started in another minute than planned.
    - **Started by hand:** the hover says so when a run was not started by the schedule.
    - **Did not complete:** the run has a red border and shows the status Marketing Cloud gives it, for example **Error**.
    - **No run found:** a run that today's schedule expected but that is not there is a dashed outline. The schedule of earlier days cannot be read, so this only shows after the first run of that automation the calendar has read.
- **Paused automations** show their real runs before now and nothing after now.
- **Month** shows up to three lines per day (four if that is all there is), one per automation, with the time or the number of runs.
    - **+6 more** opens that day. So does a click on the day's number.
    - **Automations that run several times on every day** stand in one row above the month instead of in every day, for example **Import orders · Every hour**. They only show in a day where a run failed or is missing.
    - **A red badge** such as **1 failed** says how many runs did not complete on that day. Those lines come first.
    - **Automations that run more often than once an hour:** their real runs are not read for the month, so a failed run of theirs may only show in the day and the week view.
- **Every automation has its own colour,** always the same one, in every view and for every user. The colour is calculated from the automation, nothing is stored.
- **⚠ marks automations that run more often than once an hour.** They can use up the automation runs of the account quickly. There can be good reasons for such a schedule; the sign only asks you to check. They are also listed below the calendar.
- **Click a run** to open that automation in Automation Studio.
- **Point at a planned run** to read how often the automation runs and when next.
- **Times are in your Marketing Cloud time zone. Dates and times are written the way your Marketing Cloud user is set up:** **14 Dec 2026, 14:30** for English (United Kingdom), **14.12.2026, 14:30** for German, **Dec 14, 2026, 2:30 PM** for English (United States). Clock changes are respected: a daily run stays at its time of day, an hourly one keeps its distance.
- **Runs are calculated from each schedule's rule,** including its end date or number of runs. Months without a day 31 have no run on "day 31".
- **Named below the calendar:** paused schedules, schedules of a kind the extension does not know, and automations that could not be read. Nothing is guessed.
- **The month view shows the plan for automations that run more often than once an hour,** also before now, because their real runs would be thousands. The day and the week view show their real runs.
- **How far back Marketing Cloud keeps runs is not known.** Days before that stay empty.
- **Only automations with a schedule are shown.** Runs of automations without one, for example file drops, are not in the calendar.
- **All business units in one calendar:** the button **All business units** shows the scheduled automations of every business unit you have access to.

    ![The automation calendar for all business units, week of December 14 to 20, 2026, with six made-up business units ticked: a strip estimates 39,598 automation runs per year, 2.6 times what Pro includes, 87% of Corporate and 39% of Enterprise; the week counts the runs per start time, with ⚠ 15 runs at 6:00 AM on working days and ⚠ 15 runs · 1 failed on Wednesday, and a panel on the right lists the 15 automations of Wednesday 6:00 AM by business unit, one of them marked Error](images/automation-calendar-all.png)

    - **Why the tab switches:** Marketing Cloud only answers for the business unit you are in. So the tab switches to each business unit, one after another, reads there, and switches back to where you started.
    - **Nothing switches before you click Start.** The calendar first says what it will do and lists your other Marketing Cloud tabs, because each switch reloads them too. Save open work first.
    - **What you see:** how many runs start at each time, for example **15 runs**. The longer the bar, the more runs. The week view shows the count alone and the time on hover; the day view also shows the time and the names of the first automations beside the bar. The view is there to find the times at which too much runs at once, and the times that are free.
    - **⚠ marks a start time with more than 10 runs.**
    - **Automations that run more often than once an hour are not counted,** because they start all the time. They are named below the calendar.
    - **Start times a few minutes apart** stand below each other, so a bar can be a little lower than its exact time. The hover and the panel say the exact time.
    - **Click a count** to open a panel on the right. It lists the automations that run at that time, sorted by business unit, each in its own colour. It stays open while you tick business units.
    - **Tick boxes** above the calendar choose which business units are counted; all are ticked at first.
    - **Day and week only:** there is no month view across business units.
    - **Automation runs per year against the editions (new):** a strip above the calendar estimates how many automation runs the account has in a year.
        - **One card per edition** shows what it includes per year: Pro 15,000, Corporate 45,000 and Enterprise 100,000. A bar in each card shows how much of that this account is likely to use, for example **61% used** or **4.1× the limit**. A card that is exceeded is orange.
        - **It is an estimate:** the runs of the current month up to the moment you clicked **Start**, scaled to 365 days. The hover says how many runs and days it is based on.
        - **What is counted:** scheduled automations. Automations that run more often than once an hour count with the runs their schedule plans. Automations started by a file drop or a trigger are not counted.
        - **System automations are not counted:** Marketing Cloud creates automations for its own features, for example **1234567-_MobileSubscriptionView-PS** for Einstein Engagement Scoring, or the ones that send data to Data 360. The Salesforce help says that system automations do not count toward the limit. The hover says how many of their runs were left out. They are still shown in the calendar, because they do run at those times; the tick box **System automations** hides them.
        - **How they are recognised:** all their activities are of the kind **Data Factory Utility**. Their names do not matter.
        - **⚠ when the estimate is above all three editions.** As soon as it is above one of them, the hover says to ask your customer success manager or account executive for the real count and, if needed, about a change of licence, to avoid an unexpected bill.
        - **Marketing Cloud does not say which edition an account has,** which is why all three are shown. A contract can name other numbers.
    - **Before and after Start:** the real runs of the current month up to the moment you clicked **Start**, and the plan after it. Days of earlier months stay empty.
    - **The lists below the calendar name the business unit** of each automation.
    - **Automations that run more often than once an hour** show the plan there, also before that moment.
    - **A run cannot be opened from there,** because an automation only opens in its own business unit.
    - **It is a picture of that moment.** **Read again** reads all business units anew; **This business unit** goes back to the normal calendar.
    - **Business units that could not be read are named** below the calendar. Only business units your user has access to can be read.
    - **Kept only in the browser tab,** until you close it. Nothing is stored anywhere else.
- **Tick box System automations:** hides the automations that Marketing Cloud created for its own features, for example for Einstein, so that your own ones are easier to see. The tick box only appears if there are any, also in the calendar of one business unit. They are shown at first.
- **Read only:** opening the calendar reads the list of automations and each scheduled automation once. The runs that happened are read for the days you look at, once per day; today is read again each time you open the calendar. **Read again** reads everything anew. It changes nothing.
- **Only inside Marketing Cloud:** the button does not appear when Automation Studio is opened in a tab of its own.
- **Always on.** This line has no switch.

### Fixed: no saved logins in a new user

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

When you create or edit a user under **Setup → Users**, the page has a username and password fields. A browser's password manager takes that for a login form.

- **Without the extension:** the browser fills one of your saved logins into the **Username**, the **External Key** and the **Temporary Password** of the user you are creating. If you do not notice, the new user is saved with someone else's details.
- **With the extension:** the browser is told that these are not login fields, so it leaves them empty.
- Chrome still shows its list of saved logins when you click into **Temporary Password** or **Confirm Password**; the extension cannot switch that list off. If you pick an entry from it by mistake, the extension takes out again what Chrome fills in. What you type there yourself stays.
- Password managers that are extensions (LastPass, 1Password, Bitwarden, Dashlane) are told to skip these fields too.
- LastPass pastes a saved login into the **Username** anyway when you click into it. The extension takes it out again at once; what you typed or pasted yourself stays.
- If a password manager writes a saved login into the **External Key** anyway, the extension puts back the key made from the username. A key you typed yourself stays.
- You can switch this off in the options, under **Saved logins on Setup's user pages**.

### Select all scopes of an installed package

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

When you add or edit an API integration under **Setup → Platform Tools → Apps → Installed Packages**, the dialog lists around a hundred checkboxes.

![Animation: the mouse clicks Select all in the Scope bar of a package dialog; every box is ticked, the button now says Deselect all, and the list scrolls down to show that the scopes further down are ticked too](images/scopes.gif)

- A **Select all** button in the **Scope** bar ticks every scope, including the ones scrolled out of view.
- Once everything is ticked, the button turns into **Deselect all**.
- Nothing is saved until you press the dialog's own **Save** button.
- Works in every language of Marketing Cloud, when adding a component and when editing one.
- Works for all three integration types: **Web App**, **Public App** and **Server-to-Server**.
- **Offline Access**, which a web app or public app has above the scopes, is left as you set it.

### Installed Packages: see at a glance which API integrations are old or expiring

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Under **Setup → Platform Tools → Apps → Installed Packages**, the columns **Last Auth Call** and **Client Secret Expires** get coloured bubbles.

![Setup's list of installed packages with six made-up packages: Last Auth Call and Client Secret Expires in green, orange, red and grey bubbles; Demo Legacy Import has a red secret that expired 2 months ago with a yellow alert sign, and the web app Demo Newsletter Signup and the public app Demo Mobile Companion show a time where Marketing Cloud writes N/A](images/installed-packages.png)

- **Client secret expires:**
    - green: in more than 3 months;
    - orange: in 2 weeks to 3 months;
    - red: today or within 2 weeks;
    - red with a yellow alert sign: already expired. It can no longer be used and needs to be rotated, or the package deleted.
    - red without the sign: the active secret expired, but a staged secret is still valid. Point at it to see until when, then give the staged secret to every client and activate it.
- **Last auth call:**
    - green: used within the last 4 weeks;
    - orange: used within the last 3 months;
    - red: longer ago.
- **Grey:** Marketing Cloud has no value.
- **Web and public apps:** Marketing Cloud writes **N/A** as their last auth call, although it knows the time. The extension writes that time instead, the way the list writes the others (for example **2 months ago**), and colours it. Point at it to see that Marketing Cloud wrote **N/A** there.
- **Point at a bubble** to read the exact date and time, and what to do.
- **Sorting by these two columns works properly.** Marketing Cloud puts every **N/A** in one unsorted block, including the web and public apps. The extension sorts the rows by their real times, and rows without a time always come last.
- Searching the list keeps the right bubble on every row.
- Read only: nothing is changed.

### Users: see at a glance who has not logged in for a while

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Under **Setup → Administration → Users → Users**:

![Setup's list of users with six made-up users: Last Login in green, orange and red bubbles, two enabled users with a red Not Enrolled for MFA and a yellow alert sign, and the disabled user Robin Demo greyed out without bubbles](images/users.png)

- **Last Login** of enabled users gets a bubble:
    - green: within the last 2 months;
    - orange: within the last 6 months;
    - red: longer ago. Point at it: check whether this user still needs access.
- **MFA "Not Enrolled"** of enabled users gets a red bubble with a yellow alert sign.
- **Disabled users** are greyed out in every column.
- Works on every page of the list, also after sorting or searching.
- Read only: nothing is changed.
- Salesforce Labs' Admin Studio (an AppExchange app) offers a user audit as a separate report. The extension marks the list in Setup itself, with nothing to install.

### Roles and business units: add and remove several users

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Marketing Cloud lists who has a role and who is in a business unit, but to change it you have to open each user.

![Setup → Roles → Manage Users for the made-up role Demo Content Editor: Select all is ticked, with the buttons Remove selected (4) and Add users; each person has the username behind the name, the disabled Robin Demo is grey, Demo Sync App User carries the label installed package and is not ticked, and Jamie Test has the role only in Demo Sales](images/manage-assignments.png)

![The window Change business unit users before saving: Kim Placeholder needs a new default business unit and gets Demo Sales, Sam Sample will be removed, and your own user Alex Example is not changed, with the reason; below it the button Save 2 changes](images/manage-users-preview.png)

- **Who has a role:** in **Setup → Roles**, **View Assignments** is now called **Manage Users**. There you can tick people and remove them together, or pick several people and add them in one go.
- **Who is in a business unit:** in **Setup → Business Units**, **View Users** is now called **Manage Users**, with the same buttons.
- **The same buttons where you edit a role or a business unit:** open a role from the list and you now find **Manage Users** next to **Save**, **Delete** and **Cancel**; on a business unit you find **Manage Roles** and **Manage Users**. Marketing Cloud only has them in the lists. If you changed something and did not save it, your browser asks before you leave.
- **The same buttons where you look at a user:** click a name in **Setup → Users** and you now find **Manage Roles** and **Manage Business Units** next to **Edit**. Marketing Cloud only has them in the list, and only after you tick the user there.
- **No waiting:** you can tick people right away. The extension finds out in the background who they are. Only if you click **Remove selected** before it knows the people you ticked, its window waits for them.
- **You see that it is still looking:** next to **Add users**, a small turning ring and a line say how many people were found so far. Usernames and grey (disabled) users show up as they are found.
- **You see who is who:** the username appears behind each name, and disabled users are grey.
- **People whose default business unit it is:** the window lists them and asks once for a new default business unit for all of them. Whoever is not in that business unit yet is added to it.
- **Everywhere or in one business unit:** when you add a role, you choose where it counts. Removing takes away only the entry you ticked. If somebody still has the role afterwards, in a business unit or everywhere, it says so. That also holds for disabled users who have it everywhere, whom Marketing Cloud leaves out of its own list.
- **You see why Save is off:** while you add users, a short red note next to **Do not add** says what is missing (**Choose where first.**) or that the same place was chosen twice for one user, and that drop-down gets a red frame.
- **Many users at once:** the list of people you picked scrolls by itself, so **Save** stays in view. Marketing Cloud's own list below scrolls by itself too, down to its last user.
- **Nothing is saved without your OK:** a window lists every change first. Then the people are saved one after another, each one is checked, and you see the result.
- **It never removes** your own access or the last administrator of an administrator role, and nobody is left without a default business unit.
- **It stops** when anything else about a person changed, when you click **Stop after this user**, or when you close the window.
- **It refuses when it is not certain,** and the window says who is not changed and why, for example when two users have the same name and it cannot tell which of them holds a role.
- **Users in a business unit you have no access to:** the extension does not change which business units they are in, because Marketing Cloud does not let you see everything there. The window says so.
- **Integrations are marked:** the users of installed packages have a label, and **Select all** leaves them out.
- **Deleting a role:** Marketing Cloud only asks "1 item(s) are selected". The question now lists the roles you ticked and says how many users and business units still have each one, with a link to **Manage Users**. Marketing Cloud deletes a role without asking again, even while someone still has it.
- **Deleting a business unit:** the question lists the business units you ticked and says which still have users. Marketing Cloud does not delete a business unit while it has users.
- **Two lists for business units:** **Will be deleted** and, in red, **Will not be deleted, because users are still in them**, each of those with its link to **Manage Users**.
- **Only what can be deleted is sent:** when you click **Delete** in the toolbar, the business units with users are unticked, so Marketing Cloud's red error about them does not come up. **Cancel** ticks them again. Works in every language of Marketing Cloud.
- **A red Delete button instead of OK** in both questions. When every business unit you ticked still has users, the button is hidden and only **Cancel** is left.
- **"Business unit cannot be deleted because it has one or more users":** this error now names the business unit, says how many users it has, and links to **Manage Users**. Remove them there, then delete it again.

### Transactional messages: SMS, push and OTT

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

![The panel Transactional Messages on its SMS tab: six made-up messages with name, key, status, code, keyword and dates, a search box and the list "All (6)" to show one status only](images/panel-list.png)

Marketing Cloud can send transactional SMS, push and OTT messages (OTT covers WhatsApp and similar channels). They are set up through the API only: no app of Marketing Cloud shows which ones exist. The extension adds a place to see, create, change and delete them. Transactional emails can be seen there as well, but not changed (see [the Email tab](#the-email-tab-read-only)).

The folder names of contents, the texts of a push content, the list for personalization and saving custom keys were seen answering on a real account. They were tried with the same requests the panel sends, not by clicking through the panel itself.

- **Closing the panel:** only the **×** in its corner closes it. **Esc** closes an open list or box inside the panel, but never the panel itself, so that nothing typed is lost by accident.
- **A new entry in the menu:** point at **Mobile Studio** at the top of Marketing Cloud. Below MobileConnect, MobilePush and GroupConnect you find **Transactional Messages**. The small icon behind it is this extension's, to show who added the entry.
- **A list per channel:** the panel that opens has the tabs **SMS**, **Push**, **OTT** and **Email**. Each lists the messages of the business unit you are in.
    - **Columns:** name, key, status, and the dates a message was created and last changed, in your local date and time. SMS also shows **Code** and **Keyword**, push shows **App** and **Content** by their names.
    - **Search:** type into the search box to filter by name, key and the channel columns.
    - **Show by status:** the list next to the search box shows only the messages of one status.
        - It offers **All** and every status that occurs in the list, each with its number, such as "All (249)", "Active (237)", "Inactive (1)", "Draft (11)".
        - It works together with search, sorting and the pages.
        - Your choice is kept per tab, also when you open a message and come back or reopen the panel.
        - The numbers are counted again when the list is read again. If no message has the chosen status any more, the list shows all.
    - **Sorting:** click a column heading; click again to turn the order round.
    - **Pages:** 50 messages per page, with **Previous** and **Next**.
    - **Only the rows scroll.** The column headings, the bar above the list and the page buttons below it stay in place.
    - **Long lists are read completely.** The panel reads 100 messages per request until Marketing Cloud has no more.
- **The list is kept, not read again and again:** switching tabs, coming back from a message and reopening the panel show the list from memory.
    - It is read again after you created, changed or deleted a message in the panel, when you click the **Refresh** button, and after you reload the page.
    - **Refresh** is the button with the reload sign next to **New … message**. Point at it to read its name.
    - A note beside it says when the list was read, such as "read 14:05".
    - It is also dropped when you change the business unit.
- **Code, keyword, app and content come a moment later:** Marketing Cloud's list does not contain them, so the panel reads each message once in the background, a few at a time, and says how far it is ("details 120 of 312").
    - What was read is kept for as long as the page is open. After a refresh, only messages that are new or were changed are read again.
    - Until all are read, sorting by these columns is switched off, and a search finds them only in the messages already read.
    - If some details cannot be read, the note says how many, such as "2 of 312 details could not be read", and sorting works anyway. Those messages sort as if the column were empty. They are asked for again the next time the list is shown.
    - **Messages Marketing Cloud lists but cannot open are left out.** Marketing Cloud sometimes lists an SMS message whose details it cannot find, for example after the mobile message behind it was deleted. The panel then reads the list once more to make sure, and hides the message.
        - The extension remembers it in its own storage, so the next time the list is shown without asking for it again.
        - If the message is changed later, or a new one gets the same key, it is shown again.
        - A message that cannot be read for any other reason, such as a server error, stays in the list.
    - On the first opening of a list with several hundred messages, that many requests go out once.
- **The details of one message:** click a row to see everything Marketing Cloud stores for it, with plain labels such as **Key**, **Message** or **Code**. Point at a label to see the name of the field in the API. **← All … messages** takes you back.
    - **Names first:** for a push message, the name of its app and of its content comes first, and the ID or key after it in small grey letters. The same goes for the content of an OTT message. If the name is not known, only the ID or key is shown.
    - **The text of an SMS is shown in the code editor**, as in the form, but only to read:
        - It has the same colours, and explains a function when you point at it.
        - You can mark and copy the text. You cannot change it there; use **Edit** for that.
        - It is as tall as the text, up to a limit; a longer text scrolls.
        - If the editor cannot be loaded, the text is shown as plain text, as before.
        - It has no **{ }** button and is never tidied: nothing changes a message you only look at.

    ![The details of a made-up push message: its app by name with a link to its settings, the title, subtitle and message of its content, and its two custom keys with their values](images/push-details.png)

    - **What a push message says:** under the content key, the details show the **Title**, **Subtitle** and **Message** of the chosen content, read from Content Builder. They are shown as they are written there, AMPscript included, and cannot be changed here. A text that is empty is left out; if the content cannot be read, the lines are simply missing.
    - **Custom keys of a push message** are listed by their name, each with its value.
    - **A warning for custom keys the app no longer has:** if a push message holds custom keys that its app does not define, a warning box at the top names them and says that saving the message here removes them. The keys are marked in the list below it.
        - The **Push** list shows a warning sign in the **App** column of such a message. Point at it to read the keys.
        - Nothing is marked when the list of apps cannot be read or does not have the app.
    - **Open this app's settings in MobilePush:** a link next to the app of a push message opens the screen where the custom keys of that app are set up, in a new tab.
    - **Open in Content Builder:** a link next to the content of a push message opens that push message in Content Builder, in a new tab. The details and the form stay open.
        - The form for changing a push message has the same link, below the **Content** field. Choose another content there and the link follows.
        - The link is one of the extension's [links to an asset](#links-to-a-content-builder-asset), so it also works for a colleague who has the extension.
        - There is no link when the content is not in the list of Content Builder, or when the panel cannot find out which business unit you are in.
        - SMS and OTT messages have no such link.
    - **Open this code in MobileConnect:** a link next to the code of an SMS message opens that code in a new tab. It is shown once the list of codes is read and has the code.

- **Create a message:** every list has a **New … message** button. It opens a form with the fields of that channel:
    - **SMS:** name, key, description, status, the text of the message, the code and keyword it is sent with, the country code of a short code, and whether the recipient is added or updated as a subscriber.
    - **Push:** name, key, description, status, the app, the custom keys of that app, the content (the customer key of the push message in Content Builder), sound and badge.
    - **OTT:** name, key, description, status, the sender (WhatsApp and its phone number) and the content.
    - **No saved logins in these forms:** the fields have names that password managers do not take for a login or a person's name, so that they leave the forms alone.
- **The text of an SMS is written in a code editor**, like the code view of Content Builder:

    ![The message of a made-up SMS in the code editor, with %%FirstName%% in colour; below it the person button, the line "43 characters · length depends on personalization" and the open list with FirstName, City and FavouriteColour](images/sms-editor.png)

    - **Colours** for AMPscript and personalisation strings, in the light or dark theme chosen in the options.
    - **Suggestions** while you type and on **Ctrl+Space**, **explanations** when you point at a function, **help with a function's inputs**, and **underlined mistakes**.
    - **Keys:** **Tab** moves on to the next field. **Esc** closes an open list of suggestions and leaves the form open. **Ctrl+S** does nothing here; the message is saved with the button of the form.
    - **Tidy the message with one click:** the **{ }** button in the corner of the editor, or **Shift+Alt+F**, tidies the AMPscript in the message: indentation, line breaks and spacing. One **Ctrl+Z** takes it back.
        - Plain text lines stay exactly as you typed them.
        - If the message cannot be tidied, a small box in the editor says why, and the message stays as it is.
    - **Format on save** (the option of that name, off by default): a click on **Save** or **Create** tidies the message first and then saves it.
        - The save is never lost: if the message cannot be tidied, it is saved as it is.
        - If you leave the form while it is still tidying, nothing is saved.
    - If the editor cannot be loaded, the plain text field stays and works as before.
    - The forms for push and OTT have no such field and are unchanged.

- **Helpers below the text of an SMS:**
    - **Insert personalization:** the button with the person sign opens a list of the attributes your business unit added to **MobileConnect Demographics**. Choose one and `%%Name%%` is put in at the cursor.
        - **Keys:** the arrow keys move through the list, **Enter** or **Space** takes the marked attribute, **Esc** closes the list and leaves the form open.
        - If the business unit has no such attributes, or they cannot be read, the button is not shown.
    - **Length:** a line says how many characters the message has, such as "42 characters".
        - Characters from the extension table of the GSM alphabet, such as `€` or `[`, count as two.
        - Characters that are not in the GSM alphabet, such as emoji or typographic quotes, are counted separately: "3 not in the GSM alphabet".
        - If the message contains `%%`, the line adds "length depends on personalization".
        - The panel does not say how many SMS parts a message needs or what it costs.
    - **Show non-GSM characters:** this button marks those characters in the code editor. The marks go away as soon as you change the message; click again to see them again.
        - The button is shown only when the message has such characters, and only with the code editor.
    - Both helpers also work with the plain text field, except for the marks.
    - A message that cannot be changed in the form has no helpers.
- **The key follows the name** while you type, as with [readable keys](#readable-keys) elsewhere, until you type a key yourself. The **Readable keys** option switches this off.
- **SMS code and keyword are two lists:** choose the code first; the keyword list then shows only the keywords of that code. A code reads like `8850 · NL · short code · SHARED`.
    - Both lists are in alphabetical order, the same every time.
    - If Marketing Cloud's lists cannot be read, both are plain text fields.
    - When you edit a message whose code or keyword is not in the lists, it stays chosen and is marked as not found.
    - The lists show what Marketing Cloud returns in its first answer, which is up to 50 codes and 50 keywords.
    - **Add a keyword on the way:** below the keyword list, **Open this code in MobileConnect** opens the chosen code in a new tab. Add a keyword there, then click **Reload keywords** (the button with the reload sign).
        - Reloading reads the codes and keywords again and keeps what you chose. It sends nothing and does not count as a change.
        - If they cannot be read, the lists stay as they were and a line says so.
- **App and content of a push message are chosen from a list** that opens below the field:
    - **The field shows the name**, and a small line below it shows the ID or key. The ID or key is what is sent, as before.
    - **It opens on every click** into the field, also when the field already holds something, and shows all entries.
    - **Every entry is shown in full length:** its name and, beside it, its ID or key. A long one continues on the next line.
    - **Type to narrow it down:** the list keeps the entries whose name or ID contains what you typed.
    - **Keys:** the arrow keys move through the list, **Enter** takes the marked entry, **Esc** closes the list and leaves the form open.
    - **What you type counts like this:**
        - An ID or key that is in the list stands for that entry. When you leave the field, it shows the name.
        - A full name that exactly one entry has stands for that entry, in any upper or lower case.
        - Anything else is sent exactly as you typed it, also a name that two entries share. The line below then says "not in the list – sent as typed".
    - **The field still takes any ID or key you type**, also one that is not in the list.
    - **A message whose ID or key is not in the list keeps it:** the field shows the ID or key itself, and nothing is sent unless you change it.
    - **App:** the list has the apps of the business unit, sorted by name.

        ![The open list of the App field: "Demo App" can be chosen, "Demo App (test)" is greyed out with "no push credentials set up"](images/push-app.png)

        - **An app without push credentials is greyed out** and says "no push credentials set up". It cannot be chosen, with the mouse or with the keys. These are the apps that MobilePush greys out too: apps with neither Android credentials nor a working iOS key or certificate.
        - **The app a message already has stays.** When you edit a message whose app has no credentials, that app is still chosen, can be kept and can be chosen again.
        - **A typed or pasted ID of such an app is refused:** a line under the field says why, and the form is not sent until you choose another app.
        - If the panel cannot find out which apps have credentials, no app is greyed out or refused.

    - **Content:** the list has the push messages of Content Builder, sorted by name. Choosing one fills in its customer key.

        ![The open list of the Content field: three made-up push messages, each with its folder, when and by whom it was last changed, and its key](images/push-content.png)

        - Every entry also names its **folder**, **when it was last changed** (in your local date and time) and **by whom**.
        - Typing the name of a folder keeps the messages in that folder.
        - If the folders cannot be read, the entries are shown without them.
        - Messages written for SMS or for in-app are left out: on an account with push messages, every transactional one held a message written for push.

    - If Marketing Cloud's list cannot be read, the field is a plain text field that shows and takes the ID or key.
- **The content of an OTT message is chosen from a list too**, which works like the one of push: name in the field, customer key below it, folder, date and author in each entry, and any typed key is still taken.
    - **Which messages it offers:** the mobile messages of Content Builder that are written for something other than push, SMS or in-app. Each entry says what it is written for.
    - **Why not "WhatsApp messages":** we do not know how Content Builder marks a WhatsApp message. On a real account we only saw messages for push, SMS and in-app.
    - **Not verified:** that the content of an OTT message is a mobile message of Content Builder at all is an assumption.
    - If there is no such message, the list says so, and you type the customer key.
    - The texts of the content, custom keys and the check for push credentials belong to push only.
    - **Sender ID stays a plain field.** Marketing Cloud's list of WhatsApp senders was empty on our account, so we do not know what an entry looks like and built nothing on a guess.
- **Custom keys of a push message:** below the **App** field, the form has one text field for every custom key of the app you chose.
    - Marketing Cloud only accepts custom keys that the chosen app defines.
    - Choose another app and the fields change to the keys of that app. An app without custom keys has none.
    - A key you leave empty is not sent.
    - You never type the name of a key, only its value.
    - When you edit a message, the keys it already has are shown at once.
    - **Keys the app no longer has:** a message can still hold a key that was removed from its app later. Marketing Cloud refuses to save such a message.
        - These keys are not fields. A red box lists them with their values and says they will be removed when you save the message.
        - Saving removes them, also when you changed nothing else.
        - The box has a link **Open this app's settings in MobilePush**. It opens in a new tab, so the form stays open. Add the key to the app there if you want to keep it.
        - Right before saving, the panel reads the list of apps again. If the keys of the app changed meanwhile, nothing is saved and the form shows the new state: check it and save again. If the list cannot be read, nothing is saved either.
        - Choose another app and the same box lists the keys that app does not have. Choose an app that has them and they are back as they were.
        - If the list of apps cannot be read, or the app is not in it, nothing is removed: all keys are sent back as they are stored.
    - Empty a key that had a value and it is taken out of the message.
    - Changing one custom key sends the whole list of custom keys, together with the other options of the message.
- **What Marketing Cloud refuses is shown:** if a message cannot be created, the form says why in Marketing Cloud's words and keeps what you typed.
- **A new message starts as Active** unless you choose another status in the form. An active message can be sent at once by anything that knows its key.
    - **Push has three statuses:** Active, Inactive and Draft. Marketing Cloud stores a new push message as Draft unless it is Active, also when you choose Inactive.
- **Links in an SMS:** two optional boxes switch on Marketing Cloud's link shortening and its tracking of the shortened links per subscriber.

    ![The two boxes for link shortening and tracking, greyed out, with the line "Link shortening is switched off for this account (Setup > MobileConnect)."](images/sms-links.png)

    - **Switched off for the account:** if your account has "Salesforce Link Shortening and Tracking" switched off in MobileConnect's setup, the two boxes cannot be ticked, and a line below them says so.
    - **Setup > MobileConnect** in that line is a link. It opens MobileConnect's administration in a new tab, so the form stays open.
    - A box that is already ticked on a message stays usable, so that you can untick it.
    - A box that cannot be ticked changes nothing in what is sent.

- **Send blockout window:** if your account has a send blockout window in MobileConnect's setup, the SMS form says above the message that messages may be held back during it, with the same link to MobileConnect's administration. There is nothing to fill in.
- **Where this comes from:** the panel reads the MobileConnect settings of the account once, when an SMS form opens, and again after **Refresh**. If they cannot be read, the form is as it would be without them.
- **Change a message:** the details have an **Edit** button. It opens the same form, filled in. The key cannot be changed.
    - Only what you changed is sent. If you change nothing, nothing is sent.
    - Right before saving, the panel reads the message again. If someone changed it meanwhile, or you changed the business unit in another browser tab, nothing is saved and the form says so.
    - After saving, the panel reads the message once more and compares it with what you sent. If Marketing Cloud answered "saved" but holds something else, the panel names the fields that differ.
- **Delete a message:** the details have a **Delete** button. The panel then asks once more, with the name, key and status of the message, and only **Delete it** deletes. Marketing Cloud cannot bring a deleted message back, and whatever still sends with its key will fail.
- **A safeguard against the wrong business unit:** right before deleting, the panel reads the message again. If it is no longer the one on screen, for example because you changed the business unit in another browser tab, nothing is deleted.
- **Creating, changing and deleting were tried on real messages:** on a business unit with SMS and push, a test message of each kind was created, changed and deleted through the panel, and nothing else on that business unit changed. OTT could not be tried, see the last point.
- **What Marketing Cloud does with a deleted message:** it keeps it, marked as deleted, and replaces its key and name with a random ID, so the key is free again. The panel leaves deleted messages out.
- **A clear message when your user lacks the rights:** when Marketing Cloud refuses to list, open, create, save or delete a message because of your user's rights, the panel says what you may not do and for which channel.
    - **SMS:** it names the permission Salesforce documents for this: **MobileConnect › General › Access** to read, **MobileConnect › Message › Create & Edit** to create, change or delete. Your admin gives it to your role in **Setup › Users › your user › Manage Roles**.
    - **Push and OTT:** Salesforce does not document which permission is needed, so the panel names none. It asks you to have your admin check your MobilePush roles (for OTT: your access to the Chat Messaging package), or give you the role **Marketing Cloud Administrator**.
    - **After a role change, log out and in again:** the panel says so, because a session keeps the rights it started with.
    - **Marketing Cloud's own words** stay in brackets at the end, with its error number.
    - **Not your role:** when Marketing Cloud answers that a business rule of the business unit is not set (error 20001), the panel says so instead, because no role changes that.
    - **Lists to choose from:** when a list in a form is refused for your rights, the field says "Your Marketing Cloud user may not read this list". You can still type the ID or key.
    - **Not tried with a user without these rights:** the messages follow Salesforce's documentation of errors and permissions.
- **Always marked as ours:** the panel shows the icon and **SFMC UX Tools** at its top, so nobody takes it for a part of Marketing Cloud.
- **OTT is untested:** it was built from Salesforce's documentation, because we have no account with WhatsApp or a similar channel. If you have one, please tell us whether it works, in the [issues on GitHub](https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/issues). The tab says so too.

#### The Email tab: read only

Transactional emails belong to a transactional send journey in Journey Builder. A change made outside that journey could break it, so the **Email** tab only shows them.

![The Email tab with made-up transactional emails: Order_Receipt_Email and Password_Reset_Email active, Account_Closed_Email inactive, each with its key, status and dates; above the list a yellow note that transactional emails are managed in Journey Builder and that this tab only shows them](images/email-list.png)

![The details of the made-up Order_Receipt_Email: its content Order Receipt with the link Open in Content Builder, its data extension Demo_Order_Receipts with the link Open in Contact Builder, its list All Subscribers with the link Open its folder in Email Studio, and the copy address orders@example.com](images/email-details.png)

- **The list and the details** work as on the other tabs: name, key, status, dates, search, sorting, pages, and every field of one message.
- **Links in the details:**
    - **Open in Content Builder** opens the email's content.
    - **Open in Contact Builder** opens the data extension it sends to.
    - **Open its folder in Email Studio** opens the folder of its list.
- **No New, no change, no delete:** the tab has none of these buttons, and the extension never sends a change for a transactional email.
- **A note on the tab** says where to manage them: Journey Builder, in their transactional send journey.
- **The ID in grey:** in the details of every tab, the ID is shown in grey, since only the API needs it.
- **Tried on a real account:** the list, the details and the three links.

### Audit Trail: changes and sign-ins

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Marketing Cloud keeps a record of what is changed in an account and of who signs in, its **Audit Trail**. It has no screen for it: the records can only be read through the API or exported to a file. The extension adds that screen.

![The Audit Trail panel on the tab Changes, with made-up events: a list of who created a role, changed its permissions or gave a user roles, with the time, the user, the action, the object type, the object and the business unit; above it the days, filters for user, action and object type, a search box and the button Download CSV](images/audit-changes.png)

![The Audit Trail panel on the tab Sign-ins, with made-up events: who signed in or out and when, whether it worked or failed, where it came from and from which IP address; above it filters for user, event, result and source](images/audit-sign-ins.png)

- **A new entry in the menu:** click your name at the top right of Marketing Cloud. Below **Setup** you find **Audit Trail**. The small icon behind it is this extension's, to show who added the entry.
- **Two tabs:**
    - **Changes:** time, user, action (such as Create or ManageRoles), object type (such as Role or AccountUser), the object's name and the business unit.
    - **Sign-ins:** time, user, event, result, source and IP address.
- **Choose the days:** **From** and **to** pick the first and the last day, the last 3 days at first, so that opening the panel reads little. They go back 60 days at most and end today. A note next to them says that Marketing Cloud keeps the events of 30 days, or of 60 with Advanced Audit Trail. Click **Show** to read them. Every day counts whole, from its first to its last second.
- **The first events show at once:** the table appears as soon as the first page is read. The rest is read in the background, newest first, and added while you look, filter or open an event. The panel says how far it is, such as "Read 120 of 480 events…", and the count says "so far" until all are read. Many events take a while: about 7,000 sign-ins took around half a minute.
- **Switching tabs or closing the panel keeps what was read:** each tab holds its events until the Marketing Cloud page is reloaded or left. It goes on reading when you look at the other tab, and pauses while the panel is closed until you open it again.
- **Show again only reads what is new:** a click on **Show** for the same days asks only for the events that came in after the newest one shown. Other days are read from the start.
- **Started by automation:** an import or a data extract that an automation started names no user in Marketing Cloud, only "Unavailable". The panel says **Started by automation** there, in the table, the filter of users and the details.
- **Tick the actions:** on the Changes tab, a box for each action, such as Create, View or Start, all ticked at first. Untick the ones you do not want to see, such as View, to hide them. The extension remembers which ones you unticked, in Chrome's extension storage on this computer, for the next time; it only hides events, it never shows more than your user may read.
- **One business unit at a time:** what was read is kept for each business unit. After you switch the business unit, the panel reads the events of the new one; switching back shows what was read there.
    - On a child business unit, Marketing Cloud lists only its own events. On the parent, it lists those of all business units. A note at the top of the panel says which of the two you are in; on the parent it advises to switch to the business unit you are after, as its own events are read much faster there.
    - **Business unit names:** the column **Business unit** shows the name of the business unit, as far as the extension knows it from the list it reads for its links; otherwise its MID. The details show the name with the MID, such as "Sales (510000002)". The CSV file has the name and the MID in two columns.
    - **On the parent**, a list above the table shows only the events of one business unit.
    - The details of a change in another business unit, opened on the parent, say that it belongs there and cannot be read here. The link into Contact Builder or Content Builder asks to switch there first; for Automation Studio, switch yourself.
- **Filters and search:** lists above the table show only one user, object type, event, result or source, and, on the parent business unit, one business unit. The search box, **Search all fields**, finds text in every column of the table. It says how many events are left, such as "3 of 10 events".
- **Pages:** as many events per page as Marketing Cloud hands out at a time, with **Previous** and **Next**.
- **Download CSV:** saves the events that the filters and the search let through as a CSV file, once all events of the days are read, with the columns of the table, to keep them somewhere or open them in a spreadsheet. The time is in UTC there, such as 2026-03-04T05:06:07Z, so that it sorts well. The file name says the tab, the MID of the business unit and the days, such as `audit-trail-changes-123456789-2026-11-07-to-2026-12-06.csv`. On a parent business unit, which lists the events of all business units, it says `all-bus` before the parent's MID, such as `audit-trail-changes-all-bus-123456789-2026-11-07-to-2026-12-06.csv`, unless the filter **Business unit** keeps only one; then it has that one's MID.
- **The details of one event:** click a row to see every field Marketing Cloud stores for it, ids included. **← Back to the list** keeps your filters.
- **What was changed, with a link:** for a change to a query, a file transfer, an automation, a data extension or a Content Builder asset, the details also show its current name and key, and a link that opens it in Automation Studio, Contact Builder or Content Builder, in a new tab.
    - It is read only when you open the details of that event, once per page, so that the list itself makes no extra requests.
    - When it was deleted meanwhile, the details say so. Imports and data extracts are not linked: Marketing Cloud records the id of that one run there, not of the activity.
- **Times** are shown in your local date and time.
- **Nothing is stored:** the events stay only in the memory of the Marketing Cloud page and are gone when it is reloaded or closed. Only a CSV file that you download stays, on your computer.
- **A clear message instead of an empty table:**
    - **Without the right role**, the panel says which one is needed: **Marketing Cloud Security Administrator**, or the permission **Audit Logging > Administer Audit Logging and API Access**. After the role was added, log out of Marketing Cloud and in again: the session you are in keeps the rights it started with.
    - **Without any events**, it says that Marketing Cloud records them only once **Enable Audit Trail Data Collection** is ticked under **Setup → Security → Security Settings**, and keeps them 30 days, or 60 with Advanced Audit Trail.
    - **Sign-ins** are recorded for the account as a whole, so a business unit below the top one may list none.
- **What Marketing Cloud records** depends on your contract. Basic Audit Trail covers sign-ins, users, roles, permissions, security settings and installed packages. Advanced Audit Trail adds changes to business units, email content, imports and exports, CloudPages, MobilePush, SMS and Automation Studio.
- **Basic or Advanced: the same panel.** Both are read the same way. Advanced only brings more events and a few more fields, such as the browser of a sign-in; the details of an event show every field there is.
- **Tried on a real account with Basic Audit Trail:** both tabs, the filters, the search and the details, on a business unit with a few changes, and the sign-ins of the top business unit (about 7,000 in 30 days). The download was tried in Chrome. The case where Audit Trail is switched off could not be tried: once it is on, Setup shows the box ticked and greyed out, on the top business unit and on one below it alike, so it cannot be switched off again.
- **Always marked as ours:** the panel shows the icon and **SFMC UX Tools** at its top.

### Business Rules: switches and limits

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Marketing Cloud's **business rules** are the switches and limits of an account: which features are on, how many users or business units it may have, and many settings that only Salesforce Support can change. Marketing Cloud shows them nowhere. The extension lists them, so you can check quickly whether a rule is on.

![The Business Rules panel of a made-up business unit, Demo Business Unit with MID 100000001: a table of five rules with their state, default, date of the last change and description; states changed from the default in yellow, LIBRARY_UPLOAD_METHOD in grey as not decoded, the extension's notes marked with its icon, What Salesforce says folded away and Improve this description below each rule; above it the search box, the filter, Download CSV and Compare all business units](images/business-rules.png)

- **A new entry in the menu:** click your name at the top right of Marketing Cloud. Below **Setup** (and **Audit Trail**) you find **Business Rules & Settings**. The small icon behind it is this extension's, to show who added the entry.
- **One panel, three tabs:** **This business unit** (the business rules of the business unit you are in), **Business rules of all business units** and **Settings of all business units**. All three are always there. Before the first comparison, the other two explain what it does and offer the **Start** button; nothing starts by itself.
- **Which business unit:** the panel names the business unit the rules belong to, with its MID.
- **One table of all rules**, sorted by name:
    - **Rule:** its name, as Marketing Cloud spells it.
    - **State:** in plain words, such as **On**, **Off**, **On, 10 business units** or **Log failures and enforce**.
    - **Default:** what Salesforce sets when nobody changed the rule.
    - **Last changed:** the date of the last change.
    - **Description:** what the rule does, in plain words written for the extension and shown in your language. Rest the mouse on it to read Marketing Cloud's own English text. A rule the extension does not know yet keeps Marketing Cloud's text. Where the extension has a note of its own, the note comes first and Salesforce's text is folded away under **What Salesforce says**; click it to unfold it.
- **Colours instead of more words:** a short legend above the table says what they mean.
    - A yellow state is **changed from the default**.
    - A grey, slanted state is **not decoded**: the values as Marketing Cloud sends them.
    - Point at a coloured state to read the same as a tip.
- **Is rule X on?** Type part of its name, or a word of its description, into the search box.
- **Filter:** all rules, only those on, only those off, those with a number or text, those changed from the default, or those not decoded.
- **The details of one rule:** click a row to see every value Marketing Cloud sends for it, unchanged. **← Back to the list** keeps your search and filter.
- **Download CSV** saves the rules that the search and filter let through as a file for Excel or any other spreadsheet.
    - One row per rule, with these columns: the rule, its state in plain words, the default, Salesforce's description, and what the extension knows about it, or **–** where it knows nothing yet.
    - The column of the state is titled with the MID and the name of your business unit, on two lines in one cell, and the MID is in the file name too. Salesforce Support knows business units by their MID.
    - A value that a spreadsheet would take for a formula gets an apostrophe in front, so opening the file runs nothing.
- **Compare all business units:** business rules can differ from one business unit to the next. Marketing Cloud only hands out those of the business unit you are in, so the button **Compare all business units** reads them one business unit after another.
    - **One run reads both:** the same run also reads the settings of each business unit (see [Settings: all business units side by side](#settings-all-business-units-side-by-side)). The tab switches to each business unit only once.
    - **How long:** about 12 seconds per business unit, so about 4 minutes for 20 business units.
    - **Before it starts,** the panel says how many business units you have access to and that this tab switches to each of them and back. Nothing happens before you click **Start**.
    - **Save open work first:** a warning in red says so. Each switch reloads every Marketing Cloud tab, and changes not saved by then are lost.
    - **Only business units you have access to:** a note says so. Business units of the account that your user cannot open cannot be read, and the note says how many there are.
    - **Other Marketing Cloud tabs:** switching the business unit reloads every Marketing Cloud tab of the browser. Unsaved work there, such as an email open in Content Builder, can be lost. When the extension finds other Marketing Cloud tabs, the panel says how many and lists them, each with a **Go to tab** button. **Check again** lists them anew.
    - **While it runs,** a box covers the whole page, so nothing can be clicked by mistake, and asks you to wait.
        - It shows which business unit is read, such as **Business unit 3 of 8**, with a turning wheel and the time so far.
        - **Cancel** stops and switches back to where you started.
    - **In the other Marketing Cloud tabs** of the same Chrome profile, a box covers the page too, while the comparison runs. They reload with each switch, so work there would be lost anyway.
        - It says that another tab reads the business rules and settings of all business units, how far it is, and that the box goes away by itself.
        - **Go to that tab** brings the tab that compares to the front.
        - The box also goes away when that tab is closed.
    - **At the end** the tab is back in the business unit you started in, and the panel shows **Business rules of all business units**. The tab **Settings of all business units** has the other half of the same run.
    - **If one part cannot be read** in a business unit, only its tab says that business unit was not read. The other tab keeps what was read there.
    - **The comparison:** one row per rule, sorted by name, and one column per business unit with its name and MID: the parent first, then the others sorted by name. The name of the business unit you are in is bold. Then come the default and the description.
        - **Show only differences** is ticked at first: only the rules whose value is not the same in every business unit are listed. Untick it to see all rules.
        - A value that differs from what most business units have is blue and bold. A short legend above the table says so.
        - When no value is held by most business units, such as **On** in one and **Off** in the other of two, every value of that rule is blue.
        - Blue, not yellow: in the comparison the colour means "differs from the other business units", while yellow on the tab **This business unit** means "changed from the default".
        - **not sent**, in grey, means that business unit does not have the rule at all.
        - Where the extension has a note, Salesforce's own text is folded away under **What Salesforce says**.
        - The table has its own scroll bars, always in view, also the one to scroll sideways.
        - As in Excel, the row with the business units and the column with the rules stay in place while you scroll: down, you still see which business unit a column is; sideways, you still see the rule. A thin grey line marks where they end.
        - **Full screen** puts the browser into full screen and the panel on the whole screen. **Exit full screen**, Esc or closing the panel ends it.
        - The search box works here too.
    - **Download CSV** saves the comparison on show: the rule, one column per business unit titled with its MID and name on two lines, the default, Salesforce's description and the extension's note. The file name has the MID of the top parent, such as `business-rules-all-bus-123456789-2026-12-06.csv`.
    - **Read again** starts a new run, which replaces both comparisons.
    - **Your own changes are picked up:** when you open the panel, and each time Security Settings, the Login IP Allowlist or Account Settings load in Setup (as they do after you save), the business unit you are in is read again and its column is brought up to date. A line above the table names the business units that were read again, with the time. Changes made by others elsewhere need **Read again**.
    - **Kept only in this tab:** both comparisons stay until you close this browser tab, also when you close the panel. Open it again from the menu entry and they are there, without a new run. Once the browser tab is closed, they are gone. They are stored nowhere else.
    - **What it cannot see:** Marketing Cloud tabs opened before the extension was installed or updated, until they are reloaded, and tabs of sites where Chrome lets the extension run only on click. Other browsers and other Chrome profiles have their own sessions and are not switched.
- **Read only:** the panel only reads. Only Salesforce Support can change business rules.
- **Honest about what is not known:**
    - Most rules are switches: their value is 0 for off or 1 for on.
    - Some keep their real value elsewhere. For example, the number of business units allowed is not in the main value but in a second one.
    - Some descriptions are wrong or say too little. For example, **DISABLE_APPROVALS_FEATURES** is described as enabling the approval features.
    - Where the extension knows better, it shows a short note, marked with its icon. Point at the icon to see where the note comes from. Marketing Cloud's own text is one click away, under **What Salesforce says**.
    - A rule whose values the extension cannot explain shows its raw values in grey, as **not decoded**, instead of a guess.
- **Share what you know:** every rule has a link below its description.
    - **Improve this description** is on every rule.
    - It opens a new issue on GitHub in a new tab, with the title already filled in: **[Business rule: new description] RULE_NAME** for a rule without a note, **[Business rule: improve description] RULE_NAME** for a rule with one. Please keep that title, so the issue can be matched to its rule.
    - The text of the issue names the rule and, where there is one, quotes the note. It asks what the rule does and where that knowledge comes from.
    - None of your account's values go along.
    - What you share there becomes a note in a later version, for everyone.
- **Nothing is kept of this business unit:** its rules are read each time you open the panel and are gone when you close it. The comparisons of all business units are kept in the browser tab, see above.
- **What it relies on:** Marketing Cloud's apps read the rules from an address of Marketing Cloud's own server that Salesforce has not documented. The panel reads that same address through the page you are logged in to. Salesforce may change it at any time; the panel then says that it could not read the rules.
- **A clear message instead of an empty table:**
    - **When Marketing Cloud refuses** to hand out the rules to your user, the panel says so. Which role this needs is not documented; it is likely one of the administrator roles. After a role was added, log out of Marketing Cloud and in again.
    - **When Marketing Cloud does not answer**, it asks whether you are still logged in.
- **Tried on a real account:** the entry in the user menu, the table of all 375 rules of a business unit, the search, every filter, the details and **← Back to the list**. The comparison of all business units was tried too. Not tried yet: what a user without administrator roles sees.
- **Always marked as ours:** the panel shows the icon and **SFMC UX Tools** at its top.

![The tab Business rules of all business units with four made-up business units, Demo Business Unit, Demo Brand North, Demo Brand South and Demo Testing, each with its MID: Show only differences is ticked, so two rules show, ForwardToAFriend, which is Off in Demo Testing, and WrapHttpGetUrls, which allows 10 HTTPGet calls per email in Demo Brand South instead of 5; the differing values are marked blue, with the default and the description in the last two columns](images/business-rules-all.png)

### Settings: all business units side by side

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Each business unit has its own **security settings**: session timeout, when logins expire, how many wrong passwords lock a user out, password rules, export and audit settings. It also has its own **Account Settings**, such as the reply address, time zone, sender domain and the company address in email footers. Marketing Cloud shows them only for the business unit you are in. The extension reads them in every business unit and puts them in one table, so you see at once where they differ.

![The tab Settings of all business units with the same four made-up business units: Show only differences is ticked, so six of nine settings show, grouped under Session Settings, Username and Logins, Password Policies and General Settings; Demo Brand South has a session timeout of 30 minutes, 5 invalid logins before lockout and another time zone, Demo Testing a minimum password length of 12 characters; the row Login IP Allowlist, right under IP Allowlisting List Source, lists two entries for Demo Brand North with an empty line between them, 192.0.2.0 – 192.0.2.255 (API+GUI) Demo office and 198.51.100.10 – 198.51.100.10 (API+GUI) Demo VPN, No entries for Demo Testing, and Uses the enterprise list in grey for the other two](images/security-settings-all.png)

- **Where:** in the panel **Business Rules & Settings** of the user menu, on its tab **Settings of all business units**. Also from three pages of **Setup**, each with a new button **Compare business units** with this extension's small icon:
    - **Security > Security Settings** and **Company Settings > Account Settings**: next to Marketing Cloud's own **Edit**.
    - **Security > Login IP Allowlist**: at the end of the toolbar.
    - Point at the icon to read what it does. Each button opens that tab of the same panel.
- **One run for both:** the comparison of the settings and that of the business rules are read in the same run. The tab switches to each business unit only once, and both tabs of the panel are filled.
- **How long:** about 12 seconds per business unit, so about 4 minutes for 20 business units.
- **Before it starts,** the panel says how many business units you have access to, that it reads the business rules and the settings, and that this tab switches to each of them and back. Nothing happens before you click **Start**.
    - **Save open work first:** each switch reloads every Marketing Cloud tab, and changes not saved by then are lost.
    - **Other Marketing Cloud tabs** are listed, each with a **Go to tab** button.
    - **Only business units you have access to** can be read.
- **While it runs,** a box covers the page with the business unit being read, the time so far and **Cancel**. Other Marketing Cloud tabs show a box too. It is the same run as **Compare all business units** of the business rules.
- **At the end** the tab is back in the business unit you started in, on Marketing Cloud's start page, and the panel opens on the tab you started from.
- **If one part cannot be read** in a business unit, only its tab says that business unit was not read. The other tab keeps what was read there.
- **The comparison:**
    - One row per setting, grouped and named as on Marketing Cloud's page.
    - One column per business unit with its name and MID: the parent first, then the others by name. The business unit you are in is bold.
    - A value that differs from what most business units have is marked.
    - **not shown** means the page of that business unit has no such row.
    - **Show only differences** is ticked at first. The search box finds settings and values.
    - **Download CSV** saves the comparison on show.
    - **Read again** starts a new run, which replaces both comparisons.
    - **Your own changes are picked up:** when you open the panel, and each time Security Settings, the Login IP Allowlist or Account Settings load in Setup (as they do after you save), the business unit you are in is read again and its column is brought up to date. A line above the table names the business units that were read again, with the time. Changes made by others elsewhere need **Read again**.
- **Login IP Allowlist:** one more row, right under **IP Allowlisting List Source**, shows which IP addresses each business unit allows for logins (**Setup > Security > Login IP Allowlist**).
    - Each allowed range on its own line, with an empty line between entries, sorted by address: start and end address, where it applies in brackets, then the description someone gave it in grey, such as `192.0.2.0 – 192.0.2.255 (API+GUI) Office`. **API+GUI** stands for Marketing Cloud's "Any", **GUI** for "User interface" and **API** for "API calls". **No entries** when the list is empty.
    - **The parent business unit** always shows its list: that is the enterprise list itself.
    - The other business units show their list only where they use **their own**. Where one uses the enterprise list, the cell says **Uses the enterprise list** in grey, because its own list does not apply then.
    - If Marketing Cloud has more entries than the extension could read, the cell says how many of how many were read.
    - If the list cannot be read, the cell says why; the settings are still shown.
    - The extension only reads the list. It never adds, changes or removes an entry.
    - **Why it helps:** admins can check in one run that every business unit follows the agreed IP allowlist rules, instead of clicking through each business unit by hand.
- **Account Settings too:** after the security settings come the settings of **Setup > Company Settings > Account Settings** that can differ between business units, under the same section titles as there:
    - **Marketing Cloud Settings:** Hide All Apps Option.
    - **General Settings:** Email Display Name, Email Reply Address (with **Verified** or **Not Verified**), Portfolio Base URL, Time Zone and Date Format.
    - **Company Information:** company name and the address, which Marketing Cloud puts into the footer of emails.
    - **Authenticated Domains:** the Sender Authentication Domain and the additional private domains, one per line.
    - **Headers and Footers:** **None**, the type Marketing Cloud names when it is not a custom one, or the text of a text header or footer. An HTML header or footer, or a text longer than 200 characters, shows as its length and a short fingerprint: the same fingerprint means the same content.
    - Left out are values that are the same everywhere or say nothing here: account name and ID (they head the columns), the SOAP addresses, Modified By, product alerts and Social Studio.
    - If the page cannot be read in a business unit, its cells say why; the security settings are still shown. If it could be read in none, one row **Account Settings** says why.
- **Same value does not mean inherited:** a business unit takes the settings of its parent until someone changes one of its own, and after that it keeps its own for good. The same value in two business units can also be copied by hand, so the table does not say which business units inherit.
- **Read only:** the extension never clicks **Edit** and never saves. Changing settings stays on Marketing Cloud's own pages.
- **Kept only in this tab:** the comparison stays until you close this browser tab, also when you close the panel. Open it again from the menu entry or the button and it is there, without a new run. It is stored nowhere else.
- **What it relies on:** the extension reads the same Security Settings, Login IP Allowlist and Account Settings pages that Marketing Cloud shows you, in a small hidden frame it adds to the Marketing Cloud page while it reads, once Marketing Cloud has opened that business unit. If Salesforce changes that page, the comparison says which business units it could not read.

### Delete in Mobile Studio

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

MobileConnect has no way to delete a message once it exists, and MobilePush only has one on the page of a single message. Marketing Cloud's API can delete them. The extension adds the buttons.

![MobileConnect's message list with five messages ticked and the extension's Delete messages dialog: three messages will be deleted, two will not, each with its reason (one belongs to a transactional SMS message, one was made by a journey)](images/mobile-delete.png)

**This deletes data in your account.** Everywhere else in these two apps the extension changes nothing by itself; here it deletes messages when you click and confirm. A deleted message cannot be brought back.

- **Where the buttons are:**
    - **MobileConnect, page of a message:** a **Delete** button in the header, next to the name.
    - **MobileConnect and MobilePush, list of messages:** a checkbox in front of the name of every row, and a button **Delete selected (n)** above the list. The button is grey while nothing is ticked.
    - All of them carry the extension's small icon, to show who added them.
- **Ticking rows:**
    - A click on the checkbox ticks the row and does not open the message.
    - A click right next to the checkbox does nothing. A click on the name opens the message, as before.
    - What is ticked is kept when you search, sort or page the list, as long as the message is still shown. A message that is no longer in the list is no longer ticked.
- **Nothing happens before you confirm:**
    - A dialog reads every chosen message again from Marketing Cloud. It does not rely on what the list shows.
    - It then names the messages that **will be deleted** and, separately, those that **will not be deleted**, each with the reason.
    - Only the click on **Delete n messages** deletes. **Cancel** sends nothing.
- **What is deleted:** every chosen message that is not refused below: SMS messages whatever their status, and push messages that are drafts or inactive. This was tried on a real account with a draft SMS message and with an active, API-triggered SMS message made in MobileConnect, and with a push message.
- **What is refused, and why:**
    - **An SMS message that belongs to a transactional SMS message.** Deleting it leaves the transactional message broken for good: it stays listed and keeps its key, but can neither be opened nor deleted (seen on a real account). Delete the transactional message in the panel [Transactional Messages](#transactional-messages-sms-push-and-ott) instead.
        - **A link takes you there:** the line ends with **Open the transactional message**, which closes the dialog and opens the panel on that message.
    - To find out, the extension reads every transactional SMS message of the business unit, once per dialog. This can take a moment on an account with many of them. If any of them cannot be read, the SMS message is refused, because the danger cannot be ruled out. The one exception: a transactional message that Marketing Cloud says no longer exists is passed over, because it has no SMS message left.
    - Deleted transactional messages stay readable, so they do not get in the way of this check (measured on a real account).
    - **A push message that is triggered by the API and has the same name as a transactional push message.** Nothing else links the two, so the name decides. Delete the transactional message in the panel instead. If the transactional push messages cannot be read, the message is refused.
        - **A link takes you there:** the line of such a message ends with **Open the transactional message**. The click closes the dialog and opens the panel on that message. When several transactional messages have the name, each gets a link with its key.
        - **The list follows:** when you delete a transactional message in the panel and close the panel, the list of MobilePush is loaded again; after a transactional SMS message, the list of MobileConnect.
    - **A push message that is active.** Active push messages are not deleted, however they are sent; drafts and inactive ones are. MobilePush's own delete button refuses active messages too. Make it inactive first.
    - **A message that a journey made.** The journey would lose its message, and deleting such a message was never tried.
        - **A link looks for the journey:** in MobilePush and in MobileConnect, the line of such a message ends with **Find the journey**. Only the click starts the search: the extension reads all journeys of the business unit, in all their versions, which can take half a minute on a large account. The dialog says how far it is.
        - **Found:** the line gets a link per journey version that uses the message, such as **Open journey "Welcome" (version 2, Published)**, which opens the journey in a new tab. The message stays refused.
        - **No journey uses it any more:** the journey, or that version of it, was deleted and left its message behind. Such a message moves to **Will be deleted**, although it is still active. This was tried on a real account for a push message and for an SMS message: the message was deleted and nothing else changed.
        - **The list can move while it is read:** Marketing Cloud hands out the journeys in no fixed order, so now and then one comes twice and another not at all. The extension then reads the list again, three times at most, until it has every version.
        - **Before the delete,** the journeys are read once more. A message that a journey uses by then is left alone.
        - **Push, only plain notifications:** an inbox or in-app message of a journey stays refused even when no journey is found, because nobody has seen how a journey names those.
        - **When in doubt, nothing changes:** if the journeys cannot be read completely, or the Marketing Cloud page is in another business unit than MobilePush, the message stays refused and the link can be clicked again. The same goes for an account with Single Send journeys that the list of journeys does not show.
    - **A message that cannot be read again, or whose answer lacks what the check needs.** When in doubt, nothing is deleted.
- **Never tried, and deleted without a special check:**
    - SMS messages that are scheduled or bound to a keyword.
    - Push messages with automations. MobilePush's own button refuses those, but the message itself does not show them, so the extension cannot tell.
- **Deleting, one message after the other:**
    - Right before its delete, each message is read once more. If it changed meanwhile, or no longer has the name the dialog showed, it is left alone and the result says so.
    - A delete that fails is shown with what Marketing Cloud answered, and the others still go on.
    - At the end the dialog says how many were deleted and how many failed, such as "3 deleted, 1 failed". When you close it, the list is loaded again; from the page of a message, MobileConnect goes back to its overview.
- **Always on:** there is no option for it.
- **Not yet tried by clicking:** the requests were tried on a real account, the buttons themselves so far only in automated tests.

### Links to a Content Builder asset

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

The address of Content Builder is always the same, whatever you open in it. So you cannot send a coworker a link to an email or a content block. The extension puts the open asset into the address.

- **What you see:**
    - Open an asset in Content Builder. The address in the browser now ends with the number of your business unit and the number of the asset, such as `#app/Content%20Builder/ux-tools/500001234/asset/12345`.
    - Go back to the list, and the numbers are gone again.
    - The page is not loaded again for this. Only the address changes.
- **The browser's Back and Forward buttons:**
    - They step through what you opened in Content Builder: from an asset back to the list, and forward to the asset again.
    - Before, Back left Content Builder at once and went to the page you were on before it.
    - Back from an asset to the list closes the asset, as its own close button does.
    - Back or Forward to an asset opens it by searching for it, as a link does. Content Builder is not loaded again for this.
    - You can go back and forward as often as you like.
    - Only what you open yourself, with a click or a key, gets a step. What Content Builder shows first, and an asset opened by a link, do not add one.
    - Email Studio is not part of this yet.
- **Sending a link:**
    - Copy the address from the browser and send it.
    - Your coworker needs this extension too.
    - With the extension, the link opens Content Builder, searches for the asset and opens it.
    - This usually takes a few seconds. Right after the page was loaded, Content Builder's first search can take about half a minute.
    - The extension waits up to one minute for the asset to show up in the search. After that it gives up and shows a note.
    - The search is only a helper. Once the asset is open, the search box is emptied again, so the list behind the asset shows everything as before.
- **When your coworker is in another business unit:**

    ![A dialog over the greyed-out Marketing Cloud page says the link belongs to the business unit Demo Brand EU while you are in Demo Brand US, with the buttons Switch and open and Stay here](images/link-dialog.png)

    - The asset is not searched for. A dialog of the extension says which business unit the link belongs to, by name, and which one your coworker is in.
    - The dialog comes early, while Marketing Cloud is still loading behind it.
    - The page behind the dialog is greyed out and cannot be used until one of the buttons is clicked. The Escape key and a click next to the dialog do not close it.
    - **Switch and open** changes to that business unit and opens the asset there.
    - For the switch, the browser goes to Content Builder's plain address in that business unit. The link itself waits in this browser tab meanwhile, and the page that opens after the switch picks it up, once.
    - **Stay here** closes the dialog and leaves everything as it is. The link is then not asked about again.
    - Nothing switches without that click.

- **When the link is from another Marketing Cloud account:**
    - The dialog says that the business unit of the link does not exist in the account your coworker is logged in to, or that they have no access to it.
    - If this browser was in that business unit's account before, the dialog also says its name and the name of its account, such as "Example Shop Germany in Example Shop". This helps people who work in several accounts.
    - There is only **Close**. Log in to the right account and open the link again.
    - This dialog also blocks the page until **Close** is clicked.
- **The list of business units the browser has seen:**
    - To give that hint, the extension keeps the numbers and names of the business units of every account you open, grouped by account.
    - The list stays in this browser, on this computer. It is sent nowhere.
    - To delete it, open the options and click **Forget the business units this browser has seen**.
- **Without the extension:** the link opens Content Builder as usual, on its list. Nothing breaks and no error is shown.
- **When the asset cannot be opened:** a small note of the extension in the corner of Content Builder says so, with the asset's number. Close it with the **×**. Nothing else is clicked or tried again.
- **Limits:**
    - It works for assets in the business unit's own content. An asset that the search does not list, such as shared content of another business unit or a web page made in CloudPages, gives the note.
    - The search shows 30 assets at most. If very many assets have a name like the one of the link, the asset may not be among them, and you get the note.
    - If the link cannot be followed, the search box keeps the name that was searched for, so you can see what was looked for.
    - The link shows the asset as a click in the list does. It does not jump into the editor.
    - Content Builder inside Email Studio's **Content** tab gets no link.
- **Nothing is changed in Marketing Cloud:**
    - To follow a link, the extension reads the asset's name once, searches for it and clicks its row.
    - For the browser's Back and Forward buttons, it clicks the close button of the open asset, or searches for the asset and clicks its row.
    - To know the business unit, it reads which one you are in, and the list of business units of your account. When a link is opened, it also looks at the business unit shown at the top of the Marketing Cloud page, and takes whichever is known first.
    - If the business unit is not known after about 10 seconds, the link is not followed and the dialog says so.
    - It saves and deletes nothing in Marketing Cloud. Switching the business unit is what Marketing Cloud's own menu does too.
- **Always on:** there is no option for it, only the button that deletes the list of business units.
- **Tried on a real account:**
    - The address gets the open asset.
    - A link opens the asset, and the search box is emptied afterwards.
    - In another business unit the dialog comes up.
    - **Switch and open** switches and opens the asset.

### Links to the extension's own windows

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

![The header of the panel Transactional Messages on its Push tab: next to SFMC UX Tools the share button now reads Link copied, beside the close button](images/copy-link.png)

- **A button with the share sign** (three joined dots) that copies a link, in **Transactional Messages**, **Business Rules & Settings**, the **Automation calendar** and the **Audit Trail**.
- **The link opens the same window** on the same tab or view, in the same business unit. It works for coworkers who have the extension too.
- **In Transactional Messages the link also names the open message:** it opens the panel right on that email, SMS, push or chat message.
- **Another business unit?** You are asked first. Then Marketing Cloud switches, and the window opens.
- **Nothing starts by itself:** a link to a comparison of all business units shows the start page of it, not a run.
- **Reload keeps it open.** Closing the window takes it out of the address.

### Back to the list from the menu in Setup

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

- **Click Roles, Users or Business Units** in the menu while one of them is open, and you are back on the list. Before, that click did nothing.

### Links into Setup

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

- **The address in the browser follows what you open** in **Setup**: the details of a role, a user or a business unit. Copy the address and send it.
- **It opens the same details** for a coworker who has the extension and access to Setup. Without the extension, it opens the list.
- **It works from any business unit,** so nobody has to switch first.
- **A reload keeps the details open,** instead of going back to the list.
- **Is it gone?** If it was deleted, or your coworker may not open it, the list says so.

### Links into Email Studio

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Email Studio's address does name what you look at, but opening that address again only gets you to the section, with an empty page. The extension makes such a link open the view.

- **What gets a link:**
    - An open data extension.
    - A folder of data extensions.
    - An open list.
    - A folder of lists.
    - A folder of groups.
    - A folder of data filters.
    - Nothing else yet. See **What gets no link** below.
- **What you see:**
    - Open one of these. The address in the browser gets one more part, `ux-tools=`, followed by the number of your business unit and the view, such as `ux-tools=500001234.r.Subscribers.CustomObjects.4711`.
    - Go to something else, and that part changes or goes away.
    - The page is not loaded again for this. Only the address changes.
- **Sending a link:**
    - Copy the address from the browser and send it.
    - Your coworker needs this extension too, to land on the exact view.
    - With the extension, the link opens Email Studio and then opens the view.
    - The extension does not go by a clock here. It waits for Email Studio itself to say that it is ready, however long that takes, and then asks for the view once.
    - Email Studio sometimes shows something else instead, such as the first list of the section, or shows the view and takes it away again a moment later. Only then does the extension ask for the view again, at most 6 times in all.
    - As soon as you click or type in Email Studio, the extension stops this. The link never pulls you back from where you went yourself.
    - While the link is being opened, the address keeps the link. After your first click or key press, or after the last try, the address follows what you open again.
- **Without the extension:** the link opens Email Studio at the section, such as **Subscribers**. Nothing breaks and no error is shown.
- **When your coworker is in another business unit, or in another account:**
    - The same dialog as for [links to a Content Builder asset](#links-to-a-content-builder-asset) comes up, with **Switch and open** and **Stay here**, or only **Close**.
    - For the switch, the browser goes to Email Studio's plain address in that business unit. The link itself waits in this browser tab meanwhile, and the page that opens after the switch picks it up, once.
    - Nothing is opened in the wrong business unit.
- **What gets no link** (the address then leads to the section only):
    - One group. Only the folder it is in gets a link.
    - One data filter. Only the folder it is in gets a link.
    - **All Subscribers**.
    - Everything in **Content**, **Interactions**, **Tracking** and **A/B Testing**, such as emails, templates, sends and reports.
    - The older pages of Email Studio, such as everything under **Admin**. Opening such a page from a link could do more than show it, so this is left out until it is known to be safe.
    - What you did inside a view: the page of a list you paged to, a sort order, a step of a wizard, an open pop-up.
- **Nothing is changed in Marketing Cloud:**
    - The extension only watches what Email Studio shows and sets Email Studio's own route. It asks Marketing Cloud for nothing here, apart from which business unit you are in.
    - A link can only name one of a short, fixed list of views, with a number or an id. It can never name a web address, and the extension never loads an address from a link.
- **Always on:** there is no option for it.
- **Tried on a real account:**
    - Every view listed under **What gets a link**: data extensions and their folders, lists, and folders of lists, groups and data filters.
    - For each of them, the address gets the view, and the link opens it from a freshly loaded page.
    - In another business unit the dialog comes up, and **Switch and open** switches and opens the data extension.
    - What is listed under **What gets no link** was not made to work and gets no link.

### Links into Contact Builder

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

In Contact Builder, the address in the browser stays the same whatever you open. So you cannot copy it to show a coworker a data extension. The extension makes the address follow what you open.

- **What you see:**
    - Open Contact Builder and go somewhere in it, for example to **Data Extensions** and then into one data extension.
    - The address in the browser changes with every step. For an open data extension it ends with something like `#app/Contact%20Builder/contactsmeta/admin.html?ux-tools=500001234%23admin/data-extension/<id of the data extension>/properties/`.
    - The number after `ux-tools=` is the number of your business unit (its MID).
    - Go back to the start of Contact Builder, and the address is Contact Builder's plain address again.
    - The page is not loaded again for this. Only the address changes.
- **The browser's Back and Forward buttons:**
    - They step through the places you opened in Contact Builder, one by one, back and forward as often as you like.
    - Before, Back left Contact Builder at once and went to the page you were on before it.
    - Only a place you open yourself, with a click or a key, gets a step. The place Contact Builder shows first, and a place it moves on to by itself, do not add one.
    - The tab that is highlighted at the top follows along: it is the one that was highlighted when you opened that place.
    - Email Studio is not part of this yet.
- **Sending a link:**
    - Copy the address from the browser and send it.
    - The link opens Contact Builder at the same place, with everything Contact Builder normally shows around it.
- **Without the extension:**
    - The link works too. This is Marketing Cloud's own kind of link; the extension only writes it into the address for you.
    - The business unit is not checked then. A coworker in another business unit lands in Contact Builder of their own business unit, where the data extension may not exist.
- **With the extension, the business unit is checked:**
    - If your coworker is in another business unit than the link, the same dialog as for [links to a Content Builder asset](#links-to-a-content-builder-asset) comes up. It names both business units.
    - **Switch and open** changes to the business unit of the link and opens the same place there. Nothing switches without the click.
    - **Stay here** leaves you in your own business unit, on Contact Builder's start page. From then on the address follows what you open, as always.
    - If the business unit of the link is not in the account your coworker is logged in to, the dialog says so and only has **Close**.
    - For the switch, the browser goes to Contact Builder's plain address in that business unit. The link itself waits in this browser tab meanwhile, and the page that opens after the switch picks it up, once.
- **A link from another business unit opens Contact Builder's start page first:**
    - Behind the dialog you see the start page of Contact Builder, not the place the link names.
    - Why: when Contact Builder is asked for a data extension that your business unit does not have, Marketing Cloud throws the browser back to the page you came from. The dialog would be gone before you could answer it. This also happens without the extension.
    - So the extension holds the place back until it knows which business unit you are in.
    - If you are in the right business unit after all, the page loads once more and opens the place. You may notice this short second load, for example right after **Switch and open** or the first time you use such a link in a browser.
    - To know this quickly the next time, the extension remembers the number of the business unit you were in last, in this browser. It looks this up again every time the Marketing Cloud page is loaded, so it is also right after you switched the business unit yourself.
    - A link that is pasted into a tab where Marketing Cloud is already open is not held back this way.
- **When the business unit cannot be read:**
    - The address still follows what you open, only without the number of the business unit.
    - Such a link opens the same place, but nothing is checked.
- **What gets no link:**
    - What you did inside a page: a search, a sort order, an open pop-up.
    - Contact Builder opened in a browser tab of its own, without the Marketing Cloud page around it.
- **Nothing is changed in Marketing Cloud:**
    - The extension only reads which place Contact Builder shows and writes it into the address in your browser.
    - It asks Marketing Cloud for nothing here, apart from which business unit you are in.
    - For a link it opens nothing itself. Marketing Cloud opens the place that the address names.
    - For the browser's Back and Forward buttons, it tells Contact Builder which place to show.
- **Always on:** there is no option for it.
- **Tried on a real account:**
    - Marketing Cloud's own kind of link opens a data extension in Contact Builder after a full reload, with and without the number of the business unit in it.
    - The address follows what you open.
    - A link from another business unit brings up the dialog, with Contact Builder's start page behind it.
    - **Switch and open** switches the business unit and then opens the data extension.
    - Marketing Cloud throws the browser back when a link names a data extension that the business unit does not have. That is why the extension holds the place back.

### Search the records of a data extension on every field

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

In Contact Builder, the **Records** tab of a data extension only searches its primary key fields. A data extension without a primary key cannot be searched at all. The extension lets you search on any field.

![The Records tab of a made-up data extension in Contact Builder: the field menu of the search is open and lists the primary key field SubscriberKey on top, marked as primary key, then every other field from A to Z below a line; the search box says "Starts with… (% = any text)" and has the extension's icon next to it; after Clear Record is the extension's small reload button](images/record-search.png)

- **Where:**
    - Contact Builder → **Data Extensions** → open a data extension → **Records**.
    - The same tab when Email Studio shows it.
- **What you see:**
    - The menu next to the search box lists every field of the data extension.
    - Primary key fields are on top and are marked with **(primary key)**.
    - All other fields follow below a line, sorted from A to Z.
    - The extension's icon next to the search box shows that the search was extended. Rest the mouse on it to read how the search works.
    - The search box itself says it in short: **Starts with… (% = any text)**.
- **Without a primary key:**
    - Marketing Cloud greys the search box out and shows no menu.
    - The extension adds the menu and switches the search box on.
    - The first field of the menu is chosen to begin with.
- **How to search:**
    - Pick a field in the menu, type into the search box and press Enter.
    - The search finds values that **start with** your text. Upper and lower case do not matter.
    - `%` stands for any text. `%shop` finds every value with `shop` anywhere in it, and `a%z` values that start with `a` and have a `z` later on.
    - `_` stands for exactly one character.
    - An apostrophe in your text is treated like `_`, so `O'Brien` is still found.
    - Empty the search box and press Enter to see all rows again.
- **Number fields:**
    - They are searched like text, by their first digits. `42` finds 42, 420 and 4200.
- **Date fields:**
    - Type a year (`2026`), a month (`2026-01`) or a day (`2026-01-15`) to get all rows of that year, month or day.
    - Any other text is compared with the date the way Marketing Cloud writes it as text, for example `Jan 15 2026`. So `Jan` finds the dates in January of every year.
- **Boolean fields:**
    - Type `true` or `1`, or `false` or `0`.
    - Any other text finds no rows.
- **The rows are shown by Marketing Cloud's own table**, with its own paging, as after its own search.
- **Nothing is changed in Marketing Cloud:** the search only reads rows.
- **How it works:**
    - A search on a primary key field is Marketing Cloud's own search, unchanged.
    - Marketing Cloud's own search ignores every other field. For those, the extension sends the search to another address of Marketing Cloud that reads the rows of a data extension, through the page you are logged in to, and hands the answer to the table.
    - If Marketing Cloud refuses such a search, the table shows the failure the way it shows its own.
- **Limits:**
    - One field at a time.
    - A search on a field that is not a primary key comes back in the order Marketing Cloud gives, not in the order of a column you sorted by.
- **Always on:** there is no option for it.

### Preview and Test: newest rows first and a search on every field

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

To preview an email for a row of a data extension, Content Builder's **Preview and Test** has a picker. It lists the oldest rows first and searches only the sendable field, such as the subscriber key. The row you just added is at the very end, and a row you know by its city or its email address cannot be found. The extension changes both.

![The Select a Subscriber picker of Preview and Test on the made-up data extension Demo_Subscribers: the field menu next to the search box is open and lists every field from A to Z, with SubscriberKey marked as sendable; the search box says "Starts with… (% = any text)" with the extension's icon next to it, and the rows are listed newest first, from a sign-up on 2026-06-12 down to 2026-01-15](images/preview-search.png)

- **Where:**
    - Content Builder → open an email → **Preview and Test** → the folder button next to the subscriber box → **Data Extensions** → pick a data extension.
- **What you see:**
    - The newest row is on top, then the older ones, page after page.
    - The menu next to the search box lists every field of the data extension. The sendable field is marked **(sendable)**, primary key fields **(primary key)**.
    - The sendable field is chosen to begin with, as before.
    - The search box says **Starts with… (% = any text)**.
    - The extension's icon next to the search box shows that the search was extended. Rest the mouse on it to read how the search works.
- **How to search:**
    - Pick a field in the menu, type the start of a value into the search box and press Enter.
    - The rules are the same as for the [search on every field in Contact Builder](#search-the-records-of-a-data-extension-on-every-field): starts with, upper and lower case do not matter, `%` stands for any text, `_` for one character.
    - Dates: a year (`2026`), a month (`2026-01`) or a day (`2026-01-15`).
    - Booleans: `true` or `1`, `false` or `0`.
    - The rows found come newest first too.
    - Empty the search box and press Enter to see all rows again.
- **Select works as before:**
    - Click a row and **Select**: the preview shows that row.
    - This also holds when several rows share one subscriber key.
- **Lists and groups** are left as they are.
- **Nothing is changed in Marketing Cloud:** the picker only reads rows.
- **How it works:**
    - The extension answers the picker's own request for a page of rows, so the rows are shown in the picker's own table.
    - For the newest rows first, it reads the last pages first.
    - A search on another field goes to another address of Marketing Cloud that reads the rows of a data extension. That address does not give the number of a row, which the preview needs, so each row found is looked up once more in the picker's own list by its sendable value.
    - So a search sends a few more small requests than before: one or two for each value of the sendable field found, more when many values start the same way.
    - If a request fails, the picker shows what Marketing Cloud itself sent.
- **Limits:**
    - One field at a time.
    - A row that was changed or deleted between the search and the lookup is left out.
    - A search on another field leaves out rows whose sendable field is empty, because they cannot be looked up by it.
- **Always on:** there is no option for it.

### Fresh records and count in Contact Builder

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Contact Builder keeps the view of a data extension. Opened again, it shows the record count it read the first time, even when rows were added in between, and its **Records** tab has no way to read the rows again while you stay on it. Until now, the way out was another folder or a reload of the whole page.

The picture under [Search the records of a data extension on every field](#search-the-records-of-a-data-extension-on-every-field) shows the extension's reload button **↻** right after **Clear Record**.

- **Where:** Contact Builder → **Data Extensions** → open a data extension.
- **The count on Properties is read again** whenever you open a data extension, from the list or from another data extension. Switching between **Properties** and **Records** does not read it again.
- **A small Reload button** (↻) on the **Records** tab, right after **Clear Record**. It has Contact Builder read the rows again, keeping your search and page, and reads the count again too. The page is not loaded again.
- **Still old?** Click **Reload** again a moment later.
- **How it works:** the rows are read by Contact Builder's own request. The count is read from Marketing Cloud's documented REST API, through Contact Builder's own page, and written into the view once that view shows the data extension. The extension asks for it only once when you open a data extension, also for its other boxes there. Nothing is changed in Marketing Cloud.
- **Option:** **Record count in Contact Builder** on the options page. On (default), the count is read whenever a data extension is opened. Off, only the **Reload** button reads it.

### A wider menu in Email Studio

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

The menu on the left of Email Studio, with the folders of data extensions, lists and more, is always 236 pixels wide. Long folder names are cut off, and deep folders need scrolling to the side. The extension lets you make it wider.

- **Drag the right edge of the menu**, the strip with the dotted grip between the menu and the content. The mouse pointer turns into a double arrow there. While you drag, a blue line shows where the edge will be; the menu takes its new width when you let go.
- **The width is remembered** on this computer, for every tab and every business unit, also after a reload. A new width also applies at once to the other open tabs of Email Studio.
- **Double-click the edge** to give the menu its own width back.
- **With the keyboard:** press Tab until the edge is chosen, then the arrow keys make the menu narrower or wider. **Home** gives it its own width back, **End** makes it as wide as it may be.
- **Limits:** never narrower than 170 pixels, and never wider than 60% of the window. In a smaller window the menu gets narrower; the remembered width comes back when the window is wide enough again.
- **Hide the menu** with the button above it, at the top right of the menu. It is Email Studio's own button; the extension gives it the icon of a side bar in place of the double arrow.
- **Or drag the edge far to the left:** when you let go left of 170 pixels, the menu is hidden. It keeps the width it had before.
- **Show the menu again** with the button at the top left, which has the same icon.
- **One control for each:** a click on the strip between menu and content no longer hides the menu, and Email Studio's thin bar that showed a hidden menu is replaced by the button.
- **Nothing is changed in Marketing Cloud**, and no request is made for it.
- **Always on:** nothing changes until you drag the edge, so there is no option for it.

### Jump between the data extensions of a folder

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

In Email Studio, an open data extension fills the page. To open another one of the same folder, you have to go back to the folder first. The extension lets you jump there directly.

- **Where:** Email Studio → **Subscribers** → **Data Extensions** → open a data extension.
- **Click its name in the path above it** (Data Extensions > … > the name), or the small arrow right after it. A list of the data extensions of the same folder opens, sorted by name, with the open one in bold and in view. It holds what Email Studio lists there: data extensions, filtered data extensions and synchronized data extensions.
- **Pick one** and Email Studio opens it, the same as by a click in the folder. The page is not loaded again.
- **Search:** the box at the top keeps the data extensions whose name holds what you type. Upper and lower case do not matter.
- **With the keyboard:** press Tab until the name in the path is chosen, then **Enter** or **Space** opens the list. The arrow keys move between the search box and the list, **Enter** opens the chosen data extension, **Esc** closes the list.
- **Read fresh each time:** the list is read from Marketing Cloud whenever you open it, so a data extension that was just created or moved is there.
- **How it works:** the extension asks Marketing Cloud's documented REST API, through the Marketing Cloud page you are logged in to, for the folder of the open data extension and for the data extensions in that folder. Only their ids and names are used. Nothing is changed.
- **Limits:**
    - Subfolders are not listed, only the data extensions of the folder itself.
    - At most 1,000 data extensions are listed. A folder with more says so below the search box.
- **Always on:** there is no option for it.

### Copy a data extension into the folder it came from

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

In Email Studio, the **Copy** dialog of an open data extension asks for a location and selects none. You have to find the folder again every time, and Marketing Cloud answers **Error: Select a folder** if you forget. With the extension, the folder of the original is selected when the dialog opens.

- **Where:** Email Studio → **Subscribers** → **Data Extensions** → open a data extension → the copy button at the top right. It works the same for an open **list**.
- **What you see:** the folder tree in the dialog opens down to the folder of the original, and that folder is marked.
- **Another folder is one click away:** click any other folder, as before. The extension does not change your choice.
- **Nothing is copied for you:** the copy is only made when you click **Copy**.
- **The key is filled in too:** with [readable keys](#readable-keys), the **External Key** follows the name you type.
- **How it works:** the extension reads the path that Email Studio shows above the open data extension (Data Extensions > … > the name) and clicks through the folder tree of the dialog along that path, the way you would. It asks nothing of Marketing Cloud itself.
- **Limits:**
    - Folders are found by their name. If the path and the tree do not fit, nothing is selected, as without the extension.
    - A data extension directly in **Shared Items** gets no folder, because that folder cannot be selected.
- **Always on:** there is no option for it.

### Retention and synchronization of a data extension

[![Engagement](images/badge-engagement.svg)](#marketing-cloud-engagement)

Marketing Cloud hides two things about a data extension that matter before you rely on its rows: what its retention policy deletes, and what it means that a data extension is synchronized from Salesforce. The extension says both on the open data extension.

- **Where:** open a data extension in Email Studio or Contact Builder.
    - **Email Studio:** a **Data Retention** box below **Used for Sending**, in Email Studio's own style. The box for synchronized data extensions is inside the grey card of its properties, above **External Key**.
    - **Contact Builder:** the box for synchronized data extensions is right below its type. Contact Builder gets no retention box, because its own **Data Retention** section shows the retention already.
- **The Data Retention box in Email Studio** shows what Email Studio otherwise hides behind **Manage Policies**:
    - **Delete Data:** individual records, all records, or the data extension with all its rows.
    - **Retention Period**, or the date of the next deletion, and whether an import starts the period again.
    - Without retention, it says that Marketing Cloud deletes no rows by itself.
    - **Edit** opens Email Studio's own **Manage Policies**, where the retention is changed.
    - **Point at the icon** for what it means: what a retention policy deletes cannot be restored, not from the Recycle Bin and not by Salesforce Support.

    ![The made-up data extension Demo_Newsletter_Subscribers in Email Studio, with the Data Retention box below Used for Sending: Delete Data Individual Records, Retention Period 6 months, Reset Period on Import Yes, and the button Edit](images/data-retention.png)

- **The box on a synchronized data extension** (Marketing Cloud Connect) tells three facts:
    - Contact, Lead and User records count as contacts from their first synchronization on.
    - One object cannot be unsynchronized by itself. Only disconnecting Marketing Cloud Connect removes synchronized data extensions, and then it removes all of them.
    - Date/time values arrive in US Central time; date-only values arrive unchanged.
    - A synchronized data extension gets no retention box: it has no retention policy, the synchronization decides what stays.

    ![The made-up synchronized data extension Contact_Salesforce in Email Studio, with the blue box Synchronized from Salesforce (Marketing Cloud Connect) above External Key, telling its three facts; there is no retention box](images/synced-data-extension.png)

- **Read only:** the data extension is read once when you open it, through Marketing Cloud's own page. Nothing is changed.
- **Thanks to** Nobuyuki Watanabe, whose [SFMC Tips](https://medium.com/@marketingcloudtips) describe how retention and synchronized data extensions behave.
- **Tried on a real account:** the box in Contact Builder and in Email Studio, and the retention box in Email Studio, including **Edit**.
- **Always on:** there is no option for it.

### Options

![The options page with its eight groups: theme, menu of the code editor, format on save, readable keys, journey names, record count in Contact Builder and saved logins, each with its default ticked, and links to a Content Builder asset with the button that forgets the business units this browser has seen](images/options.png)

Click the extension's icon in Chrome's toolbar. Every change applies at once; no reload is needed.

- **Theme of the code editor**: like your computer (default), Light Modern or Dark Modern.
- **Right-click menu**: your browser's menu (default) or Marketing Cloud's.
- **Format on save**: off (default) or on.
- **Readable keys**: on (default) or off.
- **Journey names**: ask for a real name before a new journey is saved, on (default) or off.
- **Saved logins on Setup's user pages**: keep the browser's saved logins out of a new or existing user (default), or leave it to the browser.
- **Record count in Contact Builder**: read it again whenever a data extension is opened (default), or only with the **Reload** button.
- **Links to a Content Builder asset**: a button that deletes the list of business units this browser has seen.

The same options are on the extension's page in `chrome://extensions` (SFMC UX Tools → Details → Extension options).

## Where it comes from, and what goes with it

The editor features are not written for this extension alone. They are the same building blocks as in the tools for working on Marketing Cloud code outside the browser, so both sides behave alike:

| Tool                                                                                                                                                                                     | What it is                                                                                            | How this extension relates to it                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [SFMC Language Service for VS Code](https://marketplace.visualstudio.com/items?itemName=joernberkefeld.sfmc-language) ([source](https://github.com/JoernBerkefeld/vscode-sfmc-language)) | AMPscript and SSJS support in VS Code: completions, hovers, diagnostics, formatting                   | The model for this extension. Both use the [sfmc-language-lsp](https://github.com/JoernBerkefeld/sfmc-language-lsp) language service, so completions, hovers, parameter help and diagnostics show the same texts and rules. The editor themes are VS Code's Light Modern and Dark Modern. |
| [prettier-plugin-sfmc](https://www.npmjs.com/package/prettier-plugin-sfmc) ([source](https://github.com/JoernBerkefeld/prettier-plugin-sfmc))                                            | Prettier plugin for AMPscript, SSJS, Marketing Cloud HTML and SQL                                     | Built into this extension; it does the formatting behind the **{ }** button, with the same settings as the VS Code extension. Use it directly to format files in a project or in CI.                                                                                                      |
| [sfmc.guide](https://sfmc.guide)                                                                                                                                                         | Reference for Marketing Cloud Engagement and Marketing Cloud Next, including every AMPscript function | The hover boxes for AMPscript link to its function pages.                                                                                                                                                                                                                                 |
| [ssjs.guide](https://ssjs.guide)                                                                                                                                                         | Reference for server-side JavaScript in Marketing Cloud, verified against the live platform           | The source of the SSJS descriptions and of the notes on what really works; the hover boxes for SSJS link to its pages.                                                                                                                                                                    |

If you write Marketing Cloud code in files, for example with [mcdev](https://github.com/Accenture/sfmc-devtools), the VS Code extension and the Prettier plugin give you there what this extension gives you in the browser.

## Installation

### Chrome Web Store

<a href="https://chromewebstore.google.com/detail/icngdchkbniamebbmhebciohjimfmjej"><img src="images/chrome-web-store-badge.png" alt="Available in the Chrome Web Store" width="206" height="58"></a>

### From source (unpacked)

1. Clone this repository.
2. Open `chrome://extensions` and switch on **Developer mode**.
3. Run `npm install` and `npm run build`.
4. Choose **Load unpacked** and pick the `dist/extension` folder.

This works the same way in other Chromium browsers such as Edge.

## Privacy

The extension collects no data and sends nothing to its author or anyone else. Its only requests go to Marketing Cloud's own servers. What it does on which page, and what it stores, is described in the [privacy policy](PRIVACY.md).

## Development

```bash
npm install
npm run lint
npm test
npm run build
```

- `src/` holds the extension's sources. `npm run build` writes the loadable extension to `dist/extension` and packs that folder as `dist/chrome-sfmc-ux-tools-v<version>.zip` for the Chrome Web Store. For **Load unpacked**, always pick `dist/extension`, not `src`.
- The build bundles `src/editor-format.js` with Prettier and `prettier-plugin-sfmc`, and `src/editor-language.js`, the files in `src/editor-language` and the `sfmc-language-lsp` package (currently 4.8.4) into one classic script each with esbuild. A third bundle, `src/editor-typescript.js`, holds TypeScript (6.0.3, the exact version the service is built for), the SSJS service of `sfmc-language-lsp/typescript` and the text of `ssjs-data`'s `sfmc-globals.d.ts`; it alone is minified. The build fails if a bundle calls `eval` or `new Function`, which Chrome does not allow. A fourth bundle, `src/editor-codemirror.js`, holds CodeMirror 5 with its HTML mode and hint addon, and `src/editor-codemirror.css` becomes CodeMirror's stylesheet: the code editor for the text of a transactional SMS, the only place where the extension brings an editor instead of working on the page's own. `src/transactional-messages.js` loads that bundle, `language-data.js`, `editor-highlight.js` and `editor-language.js` with `import()` into its own (isolated) world when an SMS form opens, which is why the manifest lists them as web accessible for `exacttarget.com`. All other files are copied as they are.
- `src/editor-language/core` holds the editor-independent logic (text and a position in, plain data out), and the files next to it bind it to CodeMirror.
- The TypeScript bundle is about 4 MB, so it is not a content script. When the language script sets up its first editor in a frame, it dispatches `sfmc-ux-tools:need-typescript` on the document; `src/editor-typescript-loader.js` (extension world) passes that on, and the service worker `src/background.js` injects `editor-typescript.js` into the page world of the document that asked with `chrome.scripting.executeScript` and answers whether that worked; after a failure the next editor that is set up asks again. TypeScript's diagnostics only run in the check after typing has paused. The language script looks the TypeScript API up at every use and falls back to the catalogue without it.
- `node scripts/measure-typescript.mjs` (after a build) prints the size of the TypeScript bundle and how long it takes to start and to answer for a 1,500-line document.
- `npm test` runs the build first, because the completion tests run the built bundle.
- `npm run icons` redraws the icons in `src/icons/`.
- **The pictures in this README** come from demo pages in `demo/`, not from Marketing Cloud: they load the built extension and show made-up content only (`Demo App`, `Jane Doe`, the code `00000`, …). `npm run screenshots` builds the extension and writes them again to `images/`, using the Edge installed on Windows without opening a window; set `SCREENSHOT_BROWSER` to the path of another Chromium browser to use that one. `node scripts/screenshots.js hover format` takes only the named pictures. The run fails if a feature is not on screen or if a page tries to reach anything but the local demo server. `puppeteer-core` drives the browser and `gifenc` writes the animations; both are only used for this.
- `npm run generate` rewrites `src/language-data.js` from the `ampscript-data` and `ssjs-data` packages; run it after updating either dependency. A test fails if the file is out of date.
- In `package.json`, `dependencies` are the packages whose code or data ends up in the shipped extension; `devDependencies` are tools for building, linting and testing. The package is never installed from npm, so the split is for clarity only.
- `codemirror` is fixed to the exact version Content Builder ships (5.65.21), so that the tests run against the editor the extension meets in the page. Change it only when Marketing Cloud updates its editor. The same version is bundled for the code editor of a transactional SMS, so it is listed under `dependencies`.
- `ace-builds` is fixed to the exact version of the Ace editor in Automation Studio's script activity (1.4.12), for the same reason. It is only used by the tests: `src/editor-language/ace` builds its mode at run time from the Ace of the page and bundles no copy of it.
- Keep `version` in `package.json` and `src/manifest.json` identical; a test checks this.
- `npm run verify:bundled-latest` compares the SFMC packages in `package-lock.json` (`sfmc-language-lsp`, `prettier-plugin-sfmc`, the data packages and what they bring along) with the newest versions on npm and fails if one is behind. The release workflow runs it before building, because the build inlines these packages. Update them with `npm install <package>@latest`.

### Releasing

Publishing a GitHub Release runs `.github/workflows/chrome-webstore-publish.yml`:

- The release tag must equal the version in `src/manifest.json` (a leading `v` is allowed), otherwise the run fails.
- The run lints, tests and builds, and attaches the zip to the release.
- For a regular release it then uploads the zip to the Chrome Web Store and submits it for publication. Google reviews every version; it goes live when the review passes. Prereleases are not uploaded.
- The upload is skipped while any of the repository secrets below is missing.

One-time setup at Google, before the first automatic upload:

1. Register a [Chrome Web Store developer account](https://chrome.google.com/webstore/devconsole) (one-time fee) and switch on 2-step verification for the Google account; the store requires it for publishing.
2. Upload the first version by hand in the developer dashboard and fill in the store listing and the privacy tab. The API cannot create an item or fill in the listing. Publish it once with the visibility it should keep, because later uploads reuse that visibility.
3. Note the **publisher ID** (the long ID in the address of the dashboard) and the **extension ID** (the item's page).
4. In a Google Cloud project, enable the **Chrome Web Store API** and create OAuth credentials. The [chrome-webstore-upload-keys](https://github.com/fregante/chrome-webstore-upload-keys) guide walks through this and yields the client ID, the client secret and a refresh token.
5. Set the OAuth consent screen to **In production**. While it is in "Testing", Google lets refresh tokens expire after 7 days, and the uploads would start failing.
6. Store the values as repository secrets: `CWS_PUBLISHER_ID`, `CWS_EXTENSION_ID`, `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET` and `CWS_REFRESH_TOKEN`.

## License

[MIT](LICENSE) © Jörn Berkefeld
