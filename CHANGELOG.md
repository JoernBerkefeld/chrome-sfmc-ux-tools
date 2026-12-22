# Changelog

## [5.0.0] - 2026-12-23

### Added

- **SFMC UX Tools speaks your language:** everything the extension writes now shows in the language of your Marketing Cloud user.
    - **Languages:** English, German, Spanish, French, Italian, Japanese and Portuguese, the languages Marketing Cloud itself is translated into.
    - **No setting needed:** it follows the Culture Code of your Marketing Cloud user.
    - **Covers everything:** labels, buttons, notes, questions, mouse-overs, the options page and the mouse-over of the extension's icon.
    - **Other languages show English,** as Marketing Cloud does.
    - **Names stay in English:** Business Rules, and the types of items, such as Data Extension, Journey or Asset.
    - **Made with AI,** not by native speakers; corrections are welcome as GitHub issues.
- **Automation Studio: see and change who gets an email about a run,** for many automations at once.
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
- **Automation Studio: pause, activate or delete several automations at once.**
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
- **Setup: add and remove several users of a role or a business unit.**
    - **Who has a role:** in **Setup → Roles**, **View Assignments** is now called **Manage Users**. There you can tick people and remove them together, or pick several people and add them in one go.
    - **Who is in a business unit:** in **Setup → Business Units**, **View Users** is now called **Manage Users**, with the same buttons.
    - **The same buttons where you edit a role or a business unit:** open a role from the list and you now find **Manage Users** next to **Save**, **Delete** and **Cancel**; on a business unit you find **Manage Roles** and **Manage Users**. Marketing Cloud only has them in the lists. If you changed something and did not save it, your browser asks before you leave.
    - **The same buttons where you look at a user:** click a name in **Setup → Users** and you now find **Manage Roles** and **Manage Business Units** next to **Edit**. Marketing Cloud only has them in the list, and only after you tick the user there.
    - **No waiting:** you can tick people right away. Who they are is found out in the background.
    - **You see that it is still looking:** next to **Add users**, a small turning ring and a line say how many people were found so far. Usernames and grey (disabled) users show up as they are found.
    - **You see who is who:** the username appears behind each name, and disabled users are grey.
    - **People whose default business unit it is:** you choose a new default business unit once for all of them when you remove them.
    - **Everywhere or in one business unit:** when you add a role, you choose where it counts. Removing takes away only the entry you ticked. If somebody still has the role afterwards, in a business unit or everywhere, it says so. That also holds for disabled users who have it everywhere, whom Marketing Cloud leaves out of its own list.
    - **You see why Save is off:** while you add users, a short red note next to **Do not add** says what is missing (**Choose where first.**) or that the same place was chosen twice for one user, and that drop-down gets a red frame.
    - **Many users at once:** the list of people you picked scrolls by itself, so **Save** stays in view. Marketing Cloud's own list below scrolls by itself too, down to its last user.
    - **Nothing is saved without your OK:** a window lists every change first. Then the people are saved one after another, each one is checked, and you see the result.
    - **It never removes** your own access or the last administrator of an administrator role, and nobody is left without a default business unit.
    - **It stops** when anything else about a person changed, when you click **Stop after this user**, or when you close the window.
    - **It refuses when it is not certain,** and the window says who is not changed and why, for example when two users have the same name and it cannot tell which of them holds a role.
    - **Integrations are marked:** the users of installed packages have a label, and **Select all** leaves them out.
- **Help when you delete roles and business units in Setup.**
    - **Deleting a role:** the question "1 item(s) are selected" now lists the roles you ticked and says how many users and business units still have each one, with a link to **Manage Users**. Marketing Cloud deletes a role without asking again, even while someone still has it.
    - **Deleting a business unit:** the question lists the business units you ticked and says which still have users.
    - **Two lists for business units:** **Will be deleted** and, in red, **Will not be deleted, because users are still in them**, each of those with its link to **Manage Users**.
    - **Only what can be deleted is sent:** when you click **Delete** in the toolbar, the business units with users are unticked, so Marketing Cloud's red error about them does not come up. **Cancel** ticks them again. Works in every language of Marketing Cloud.
    - **Other languages of Marketing Cloud:** the Setup helpers no longer depend on English button names and headings.
        - The buttons **View Assignments** and **View Users** are renamed to **Manage Users** in every language.
        - The three lists of a role are told apart in every language.
        - Disabled users and missing multi-factor sign-in are recognised in every language, with the texts Marketing Cloud itself hands the page.
        - A package without a value in **Installed Packages** is recognised in every language.
    - **A red Delete button instead of OK** in both questions. When every business unit you ticked still has users, the button is hidden and only **Cancel** is left.
    - **"Business unit cannot be deleted because it has one or more users":** this error now names the business unit, says how many users it has, and links to **Manage Users**. Remove them there, then delete it again.
    - This works in every language of Marketing Cloud.
- **The menu in Setup leads back to the list.** Click **Roles**, **Users** or **Business Units** while one of them is open, and you are back on the list. Before, that click did nothing.
- **Links to the details of a role, a user or a business unit in Setup.**
    - **The address in the browser follows what you open** in **Setup**: the details of a role, a user or a business unit. Copy the address and send it.
    - **It opens the same details** for a coworker who has the extension and access to Setup. Without the extension, it opens the list.
    - **It works from any business unit,** so nobody has to switch first.
    - **A reload keeps the details open,** instead of going back to the list.
    - **Is it gone?** If it was deleted, or your coworker may not open it, the list says so.
- **Links to the extension's own windows.**
    - **A button with the share sign** (three joined dots) that copies a link, in **Transactional Messages**, **Business Rules & Settings**, the **Automation calendar** and the **Audit Trail**.
    - **The link opens the same window** on the same tab or view, in the same business unit. It works for coworkers who have the extension too.
    - **In Transactional Messages the link also names the open message:** it opens the panel right on that email, SMS, push or chat message.
    - **Another business unit?** You are asked first. Then Marketing Cloud switches, and the window opens.
    - **Nothing starts by itself:** a link to a comparison of all business units shows the start page of it, not a run.
    - **Reload keeps it open.** Closing the window takes it out of the address.

### Changed

- **Business Rules & Settings always shows its three tabs.** Before the first comparison, **Business rules of all business units** and **Settings of all business units** explain what the comparison does and offer the **Start** button. Nothing starts by itself.
- **Business Rules & Settings describes the rules in your language.** The descriptions are now there in all seven languages of the extension. Most are Salesforce's own text, translated; more than 50 are rewritten in plain words. Rest the mouse on a translated or rewritten description to read Marketing Cloud's own English text. The search finds both. A rule the extension does not know yet keeps Marketing Cloud's text.

### Fixed

- **Names with accents read right in Setup's list of users:** a name like Jörn showed as "J&#246;rn". Marketing Cloud stores such names twice encoded; the extension now shows the letters.
- **Dates and times follow your Marketing Cloud user.**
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
- **Comparison of all business units: your own changes are picked up.**
    - When you open **Business Rules & Settings**, and each time Security Settings, the Login IP Allowlist or Account Settings load in Setup (as they do after you save), the business unit you are in is read again and its column is brought up to date.
    - A line above the table names the business units that were read again, with the time.
    - Changes made by others elsewhere need **Read again**.
- **The parent business unit shows its Login IP Allowlist:** in **Settings of all business units**, the parent's column said **Uses the enterprise list** when its setting was **Defined at Enterprise level**. But the parent's list is the enterprise list, so its entries are now always listed there.

## [4.0.0] - 2026-12-16

### Added

- **Settings of all business units side by side**: each business unit has its own security settings, such as session timeout, lockout and password rules, and its own Account Settings, such as reply address, time zone and sender domain. Marketing Cloud shows them only for the business unit you are in. They are now read in every business unit you have access to and listed in one table, on a new tab **Settings of all business units** of the panel in the user menu. A new button **Compare business units** on three of Marketing Cloud's own pages opens that tab too: **Setup > Security > Security Settings** and **Setup > Company Settings > Account Settings** (next to **Edit**), and **Setup > Security > Login IP Allowlist** (at the end of the toolbar).
    - **One run for both:** one run reads the business rules and the settings of every business unit. The tab switches to each business unit only once. Before it starts, the panel says what happens, warns to save open work and lists the other Marketing Cloud tabs. Nothing happens before you click **Start**. The tab then switches to each business unit and back, with a box over the page, the time so far and **Cancel**.
    - **How long:** about 12 seconds per business unit, so about 4 minutes for 20 business units.
    - **If one part cannot be read** in a business unit, only its tab says that business unit was not read. The other tab keeps what was read there.
    - **One table:** one row per setting, grouped as on Marketing Cloud's page, one column per business unit, the parent first. Values that differ from what most business units have are marked; **not shown** means that business unit's page has no such row.
    - **Show only differences** (on at first), search, **Download CSV** and **Read again**, which reads both again.
    - **Login IP Allowlist too:** one more row, right under **IP Allowlisting List Source**, lists the allowed IP address ranges of each business unit (**Setup > Security > Login IP Allowlist**), one per line with an empty line between them, as start and end address, where it applies (**API+GUI**, **GUI** or **API**) and its description in grey, or **No entries**. It shows them only where the business unit uses its own list; where it uses the enterprise list it says so in grey and does not read that business unit's list at all. If Marketing Cloud has more entries than it could read, it says how many of how many. If the list cannot be read, the settings are still shown and the cell says why. This way admins can check in one run that every business unit follows the agreed IP allowlist rules, instead of clicking through each business unit by hand.
    - **Account Settings too:** Hide All Apps Option, Email Display Name, Email Reply Address (with **Verified** or **Not Verified**), Portfolio Base URL, Time Zone, Date Format, the company name and address, the Sender Authentication Domain and additional private domains, and the headers and footers (**None**, another type Marketing Cloud names, the text, or for HTML and long texts their length and a short fingerprint). Values that are the same everywhere or say nothing, such as the SOAP addresses, are left out. If the page cannot be read, its cells say why and the security settings are still shown.
    - **No claim about inheritance:** the same value in two business units does not show that one inherits it from the other, and the panel says so.
    - **Read only:** it never opens **Edit** and never saves.
    - **Kept only in this browser tab,** until it is closed. Closing the panel keeps both comparisons; opening it again shows them without a new run.
    - The extension runs one more script on Marketing Cloud's own Security Settings, Login IP Allowlist and Account Settings pages and in a hidden frame of the Marketing Cloud page. It needs no new permission.

- **Automation Studio: how often an automation runs, and when next.** Automation Studio's list only says when each automation ran last. Under the description of every scheduled automation it now also says how often it runs and when it runs next, for example **Every hour · next Dec 14, 2026 12:30 AM**.
    - **Paused schedules** start with **Paused** and show no next run. Schedules that run only once say **Once** and the date and time. Automations without a schedule get no line.
    - **The next run is Marketing Cloud's own:** the time Marketing Cloud itself has planned, not a calculation of the extension.
    - **Times are in your Marketing Cloud time zone,** the same as the column **Last Run**, also when the schedule was set up in another time zone. Days of the week follow your time zone too.
    - **Dates and times are written the way your Marketing Cloud user is set up** (for example **14 Dec 2026, 18:03**), and the column **Last Run** is rewritten the same way. Automation Studio itself always writes them the American way. Point at a date in **Last Run** to read what Marketing Cloud wrote.
    - **Point at the line** to read Marketing Cloud's own sentence about the schedule, its rule and its time zone.
    - **Read only:** it reads each automation the list shows once, and again after you opened an automation and came back. It changes nothing.
    - The extension runs three more scripts in Automation Studio. It needs no new permission.
- **Automation Studio: a calendar of all schedules.** A new button **Calendar** next to **New Automation** opens a calendar over the page. It shows the runs of all automations of the business unit that have a schedule, like meetings: before now what really happened, after now what is planned.
    - **Three views:** **Day**, **Week** and **Month**, with arrows, **Today** and a date field to move around.
    - **Automations that run so often that their runs would touch** are one tall striped block per day that says how often and how many times.
    - **Every automation has its own colour,** always the same one.
    - **⚠ marks automations that run more often than once an hour,** because they can use up the automation runs of the account quickly. They are also listed below the calendar.
    - **Runs that happened are as long as they really took.** Their hover says start and end to the second, and the length.
    - **Runs to come are as long as the automation took on average so far.**
    - **What differs from the plan is said:** a run that started late, a run started by hand, a run that did not complete (red border and its status), and a run today's schedule expected but that is not there (dashed outline).
    - **A red line marks now** on today.
    - **Click a run** to open that automation. Point at it to read more.
    - **Times are in your Marketing Cloud time zone,** and dates and times are written the way your Marketing Cloud user is set up. Clock changes are respected.
    - **Named below the calendar:** paused schedules, schedules of a kind the extension does not know, and automations that could not be read.
    - **The month view shows the plan for automations that run more often than once an hour,** also before now. The day and the week view show their real runs.
    - **Only automations with a schedule are shown.**
    - **With more than 10 scheduled automations, day and week count the runs per start time** instead of drawing each automation. The longer the bar, the more runs. Click a count to see the automations in a panel on the right.
    - **Day and week show the name first, then the time,** and a run is as wide as the free space beside it.
    - **The month view shows up to three lines per day and "+6 more",** which opens the day. A red badge says how many runs failed. Automations that run several times on every day stand in one row above the month.
    - **An hour is tall enough** that runs a few minutes apart can be told from each other.
    - **All business units in one calendar (new).** The button **All business units** shows the scheduled automations of every business unit you have access to.
        - **How it reads them:** Marketing Cloud only answers for the business unit you are in, so the tab switches to each business unit, one after another, and back. It tells you first, lists your other Marketing Cloud tabs, and nothing switches before you click **Start**.
        - **What it shows:** how many runs start at each time, for example **15 runs**, in the day and the week view. The longer the bar, the more runs. The week shows the count alone and the time on hover; the day also shows the time and the first automation names. **⚠** marks a start time with more than 10 runs. Click a count to open a panel with the automations that run then, sorted by business unit.
        - **Tick boxes** choose which business units are counted.
        - **Automation runs per year against the editions (new):** a strip above the calendar estimates the runs of a year from the current month and sets them against what Pro (15,000), Corporate (45,000) and Enterprise (100,000) include. The hover says what the estimate is based on and, above an edition's number, whom to ask. Automations that Marketing Cloud creates for itself, for example for Einstein, are not counted, because Salesforce does not count them either.
        - **Tick box System automations:** hides those automations in the calendar, also in the calendar of one business unit.
        - **Before and after Start:** the real runs of the current month up to the moment you clicked Start, and the plan after it. Earlier months stay empty. **Read again** reads all business units anew.
        - **Automations that run more often than once an hour** show the plan there, also before that moment.
        - **A run cannot be opened from there,** because an automation only opens in its own business unit. **This business unit** goes back to the normal calendar.
        - **Kept only in the browser tab,** until you close it.
    - **Read only:** it reads the list of automations and each scheduled automation once per opening of the page, and the runs that happened for the days you look at. **Read again** reads everything anew. It needs no new permission.
- **Installed Packages: coloured bubbles for Last Auth Call and Client Secret Expires.** Under **Setup > Platform Tools > Apps > Installed Packages** both columns now show their value in a green, orange, red or grey bubble, so old or expiring API integrations stand out.
    - **Client secret:** green when it expires in more than 3 months, orange from 2 weeks to 3 months, red within 2 weeks.
    - **Expired secret:** red with a small yellow alert sign. Point at it: the secret can no longer be used and needs to be rotated, or the package deleted.
    - **Expired, but a staged secret is still valid:** red without the sign. Point at it to see until when the staged secret is valid.
    - **Last auth call:** green when used within the last 4 weeks, orange within the last 3 months, red when longer ago.
    - **Grey:** Marketing Cloud has no value.
    - **Web and public apps:** Marketing Cloud writes **N/A** as their last auth call although it knows the time. The extension writes that time instead, the way the list writes the others (for example **2 months ago**), and colours it. Its hover says that Marketing Cloud wrote **N/A**.
    - **Point at a bubble** to read the exact date and time, and what to do.
    - **Sorting fixed:** Marketing Cloud sorts every **N/A** into one unsorted block, including the web and public apps. Sorted by either column, the rows now follow their real times, and rows without a time always come last.
    - **Exact times:** the list itself only says "3 months ago". The extension reads the exact times from the same data the list loads. Sorting and searching keep the right bubble on every row.
    - **Read only.** It needs no new permission.
- **Users: Last Login, MFA and disabled users at a glance.** Under **Setup > Administration > Users > Users**:
    - **Last Login** of enabled users: green within the last 2 months, orange within the last 6 months, red when longer ago.
    - **MFA "Not Enrolled"** of enabled users: red with a small yellow alert sign.
    - **Disabled users** are greyed out in every column.
    - **Read only.** It needs no new permission.
- **Fresh records and count in Contact Builder**: Contact Builder keeps the view of a data extension, so one that is opened again shows the record count from before, and its Records tab cannot read the rows again while you stay on it.
    - **On opening:** the count on Properties is read again whenever a data extension is opened, from the list or from another one; switching tabs does not read it.
    - **Reload button:** a small ↻ button on the Records tab, right after Clear Record. It has Contact Builder's grid (a Fuel UX repeater) read its rows again with its own request, keeping the search and the page, and reads the count again.
    - **How:** the count comes from Marketing Cloud's documented REST API (`data/v1/customobjects/{id}`), through Contact Builder's own page. It is written once the view shows that data extension (its name in the header), then left to Contact Builder, so Clear Records and the like still update it. The box with the retention and the synchronization facts reads the same data extension at the same moment; both use one request.
    - **Limits:** right after rows were added, the count or the rows can still be the earlier ones for a moment; Reload can be clicked again.
    - **Option:** **Record count in Contact Builder**, on by default; off, only the Reload button reads the count.
    - The extension runs two more scripts and a stylesheet in Contact Builder (`https://*.marketingcloudapps.com/contactsmeta/`), where it ran already. Outside a data extension they read no setting and watch nothing. No new permission.
- **Preview and Test: search a data extension on any field, newest rows first** ([#13](https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/issues/13)): the picker of Preview and Test in Content Builder lists the rows of a data extension oldest first and searches its sendable field only, such as the subscriber key.
    - **Newest first:** the rows now come with the newest row on top, page after page.
    - **Any field:** the menu next to the search box lists every field of the data extension. Pick one, type the start of a value and press Enter.
    - **Same search rules as the record search in Contact Builder:** starts with, `%` for any text, `_` for one character, dates as `2026`, `2026-01` or `2026-01-15`, booleans as `true` or `1`, `false` or `0`.
    - **Select works as before:** the preview shows the row you picked, also when several rows share one subscriber key.
    - **Marked:** the search box says **Starts with… (% = any text)**, the sendable field is marked **(sendable)** in the menu, and the extension's icon next to the box explains the search when you point at it.
    - **Lists and groups** are left as they are.
    - **How:** the extension answers the picker's own request for a page of rows. A search on another field than the sendable one goes to Marketing Cloud's documented route for the rows of a data extension (`data/v1/customobjectdata/{id}/rowset`); each row found is then looked up in the picker's own list by its sendable value, so that the preview gets its row number. A search therefore sends some more small requests than before: one or two for each value of the sendable field found, more when many values start the same way.
    - **Limits:** one field at a time. Rows that were changed or deleted between the search and the lookup are left out, and so are rows with an empty sendable field.
    - The extension runs three more scripts and a stylesheet in Content Builder, where it ran already. No new permission.

### Changed

- **One panel for business rules and settings:** the user menu entry **Business Rules** is now called **Business Rules & Settings**, and so is its panel. It has three tabs: **This business unit**, **Business rules of all business units** (before: **All business units**) and **Settings of all business units**.
- **Compare all business units** now reads the business rules and the settings in the same run. Otherwise it works as before.

### Fixed

- **Sharp icon on high-resolution screens:** the small icon the extension puts into Marketing Cloud pages to mark what it added was blurry on 4K monitors and tablets. It now stays sharp on every screen, and it looks the same as before.

## [3.0.0] - 2026-12-08

### Added

- **The Audit Trail on screen**: Marketing Cloud records what is changed in an account and who signs in, but shows it nowhere. A new entry **Audit Trail** in the user menu, below **Setup**, opens a panel that lists these events.
    - **Two tabs:** **Changes** and **Sign-ins**, each with its own columns.
    - **Days to show:** the last 3 days at first; pick others with **From** and **to**, up to 60 days back and no later than today, with a note on how long Marketing Cloud keeps the events.
    - **Filters and search** on user, object type, event, result, source and any text, and a box to tick for each action. The actions you untick are remembered for the next time.
    - **Started by automation** in place of "Unavailable" where an automation started an import or a data extract.
    - **Each business unit on its own:** after a switch, the panel reads the events of the new business unit; switching back shows what was read there. A note says that the parent lists the events of all business units and a child only its own.
    - **Business unit names** in the table and the details, with a filter of them on the parent; the CSV file has the name and the MID in two columns. The details of another business unit's change say it cannot be read there.
    - **Pages** and **the details of one event** with every field.
    - **No waiting for many events:** the first page shows at once and the rest is read in the background. Each tab keeps what it read until the page is reloaded, also when the panel is closed and opened again, and **Show** for the same days only reads what is new.
    - **What was changed, with a link:** the details of a change to a query, file transfer, automation, data extension or Content Builder asset show its name and key, and open it in Automation Studio, Contact Builder or Content Builder. It is read only when you open those details.
    - **Download CSV** saves the events that the filters let through as a file, with the time in UTC. The file name has the MID of the business unit, or `all-bus` and the MID of the parent, like the files of the business rules.
    - **Basic and Advanced Audit Trail** both work: Advanced only brings more events and fields.
    - **A clear message** when your user lacks the role Marketing Cloud Security Administrator, or when there are no events, with where Audit Trail is switched on.
    - **Nothing is stored:** the events are read when you click **Show** and stay only in the open page, until it is reloaded; only a CSV file you download stays on your computer.
    - **Tried on a real account:** both tabs, filters, search and details, including about 7,000 sign-ins of a top business unit, and the download in Chrome. The case where Audit Trail is switched off could not be tried: once on, Setup does not let it be switched off.
    - The extension runs one more script and stylesheet on the Marketing Cloud page (`https://mc.<stack>.exacttarget.com/cloud/`), where it ran already. It needs no new permission.
- **Business rules on screen**: Marketing Cloud's business rules are the switches and limits of an account, such as which features are on and how many users or business units it may have. Only Salesforce Support can change them, and Marketing Cloud shows them nowhere. A new entry **Business Rules** in the user menu, below **Setup** and **Audit Trail**, opens a panel that lists them.
    - **One table:** rule, state in plain words, default, last change and Marketing Cloud's own description.
        - States changed from the default are yellow, those not decoded grey and slanted; a short legend explains the colours.
        - Where the extension has a note, Marketing Cloud's description is folded away under **What Salesforce says**.
    - **Search and filter:** find a rule by a part of its name or description; show only rules that are on, off, have a number or text, were changed from the default, or are not decoded.
    - **The details of one rule** show every value Marketing Cloud sends for it.
    - **Download CSV** saves the rules on show as a file: rule, state in plain words, default, Salesforce's description, and the extension's note. The state column is titled with the MID and name of the business unit, and the MID is in the file name.
    - **The panel names the business unit** the rules belong to, with its MID.
    - **Compare all business units:** a button reads the business rules of every business unit you have access to, one after another, in the same tab, and then switches back to where you started.
        - Before it starts, it warns when other Marketing Cloud tabs are open, because the switch reloads them too. It says how many there are, with a **Go to tab** button for each.
        - A warning in red asks to save open work first, because each switch reloads every Marketing Cloud tab.
        - A note says that only business units you have access to can be compared, and how many others the account has.
        - A box covers the whole page while it runs: which business unit of how many is read, a turning wheel, the time so far, and **Cancel**.
        - Every other Marketing Cloud tab of the same Chrome profile is covered by a box too, until the comparison ends or its tab is closed. It says that another tab is comparing, how far it is, and has a **Go to that tab** button.
        - The panel then has a second tab, **All business units**, with one row per rule, sorted by name, and one column per business unit (name and MID): the parent first, then the others by name, with the name of the business unit you are in in bold. **Show only differences** is on at first, so only rules whose value is not the same everywhere are listed; values that differ from most business units are blue and bold, and every value of a rule where no value is held by most of them.
        - The table keeps its scroll bars in view, its row of business units and its column of rules stay in place while you scroll, and **Full screen** shows it on the whole screen.
        - **Download CSV** saves that view, with the MID and name of each business unit in its column title and the MID of the top parent in the file name.
        - The comparison is kept only in this browser tab, until you close it.
    - **Honest readings:** rules that keep their number in an unusual place, such as the limit of business units, are read correctly. Notes correct or add to Marketing Cloud's descriptions where they are wrong or too short, each with its source. Rules the extension cannot explain show their raw values in grey, as **not decoded**.
    - **Share what you know:** every rule has a link. The link reads **Improve this description** on every rule.
        - The link opens a new issue on GitHub in a new tab. Its title is already filled in, **[Business rule: new description] RULE_NAME** or **[Business rule: improve description] RULE_NAME**, and its text asks to keep that title.
        - The text also names the rule and, where there is one, quotes the note.
        - None of your account's values go along.
    - **Read only, nothing kept:** the rules are read when the panel opens and are gone when it closes.
    - **What it relies on:** an address of Marketing Cloud's own server that its apps use but Salesforce has not documented. It may change without notice.
    - **Tried on a real account:** the entry, all 375 rules of a business unit, search, filters and details, and the comparison of all business units. Not tried yet: what a user without administrator roles sees.
    - The extension runs two more scripts and one more stylesheet on the Marketing Cloud page (`https://mc.<stack>.exacttarget.com/cloud/`), where it ran already. It needs no new permission.
- **Transactional emails in the panel, to look at only**: the panel **Transactional Messages** has a fourth tab, **Email**, next to SMS, Push and OTT.
    - **The list and the details** of every transactional email of the business unit, like on the other tabs: name, key, status, dates, and every field of one message.
    - **Links:** the details open the email's content in Content Builder, its data extension in Contact Builder and the folder of its list in Email Studio.
    - **Read only:** no **New**, no change and no delete on this tab. Transactional emails belong to a transactional send journey in Journey Builder; a change made outside it could break that journey. A note on the tab says so and points there.
    - **Rights:** a user who may not read them gets the same clear message as on the other tabs.
    - **Tried on a real account:** the list, the details and the three links.
- **Retention in Email Studio**: Email Studio shows nothing of a data extension's retention on the data extension itself; it is only set behind **Manage Policies**. The open data extension now has a **Data Retention** box, below **Used for Sending**, in Email Studio's own style.
    - **What it shows:** the same fields as Contact Builder, such as **Delete Data** ("Individual Records", "All records", or "All records and data extensions") and **Retention Period** ("30 days"), or the date of the next deletion, and whether an import starts the period again. Without retention it says so.
    - **Edit** opens Email Studio's own **Manage Policies**, where the retention is changed.
    - **Point at the icon** for what it means: what a retention policy deletes cannot be restored, not from the Recycle Bin and not by Salesforce Support.
    - **Not on synchronized data extensions:** they have no retention policy; the synchronization decides what stays.
    - **Contact Builder** shows the retention itself, so nothing is added there.
    - **Tried on a real account:** with retention, including **Edit**, which was closed without saving.
- **Synchronized data extensions explained**: on a data extension synchronized from Salesforce through Marketing Cloud Connect, a box tells three facts Marketing Cloud does not show there.
    - Contact, Lead and User records count as contacts from their first synchronization on.
    - One object cannot be unsynchronized by itself: only disconnecting Marketing Cloud Connect removes synchronized data extensions, and then all of them.
    - Date/time values arrive in US Central time; date-only values arrive unchanged.
    - **Where:** in Contact Builder right below the data extension's type, and in Email Studio inside its grey properties card, above **External Key**.
    - **Tried on a real account:** in Contact Builder and in Email Studio, without changing anything.
- **Thanks to** Nobuyuki Watanabe, whose [SFMC Tips](https://medium.com/@marketingcloudtips) describe how retention and synchronized data extensions behave.
- Both run on Contact Builder and Email Studio, where the extension ran already, and read the data extension through Marketing Cloud's own page. They need no new permission.

### Changed

- **Transactional messages: a clear message when your user lacks the rights.** Before, the panel only showed Marketing Cloud's short "Insufficient Privileges".
    - **It says what you may not do:** read, create, change or delete transactional SMS, push or OTT messages.
    - **SMS:** it names the permission Salesforce documents: **MobileConnect › General › Access** to read, **MobileConnect › Message › Create & Edit** to change.
    - **Push and OTT:** Salesforce documents no permission for them, so none is named. It points to your MobilePush roles, the Chat Messaging package for OTT, or the role **Marketing Cloud Administrator**.
    - **It reminds you** to log out and in again after a role change.
    - **Marketing Cloud's own words** and error number stay at the end.
    - **A business rule that is not set** (error 20001) is told as such, not as missing rights.
    - **Lists in a form** that are refused for your rights say so in the field.
    - **Not tried with a user without these rights:** built from Salesforce's documentation.
- **Transactional messages: IDs in grey.** In the details of a message, on every tab, the ID is shown in grey, since you rarely need it; name and key stay in front.

### Fixed

- **Formatting: a browser script written by AMPscript stays working.** Content Builder removes a `<script>` element on save, so some people let AMPscript write the two tags, for example `%%=Concat("<", "script>")=%%` … `%%=Concat("<", "/script>")=%%`.
    - **Before:** the tidy button, Shift+Alt+F and format on save ran the script's lines together, and a `//` comment could then swallow the code after it.
    - **Now:** the code between the two expressions is formatted as JavaScript, like a real `<script>` element.
    - **Recognised:** `Concat` with fixed text, in any letter case, quotes and spacing, also split differently or nested, with or without attributes on the tag.
    - **Left as written:** a tag built from variables, data or other functions, or a plain string without `Concat`.
    - **Also fixed:** the last line break of the content is kept, and no `;` is added after AMPscript that stands alone in a script.
    - Comes with prettier-plugin-sfmc 2.4.0.
- **Select all scopes, also for a web app or public app**: the **Select all** button was missing when the integration type was **Web App** or **Public App**. It only showed for **Server-to-Server**.
    - **Why:** these two types have an **Offline Access** checkbox right under the **Scope** bar, and the button ended up hidden inside it.
    - **Now:** the button sits in the **Scope** bar for all three types.
    - **Offline Access stays yours:** the button does not tick it, because it is not a permission but decides whether the app gets a refresh token.
    - **Tried on a real account:** all three types, select and deselect, without saving.

## [2.0.0] - 2026-12-01

### Added

- **Readable keys for a copied data extension or list**: in Email Studio, the **Copy** dialog of an open data extension or list left the **External Key** empty, so the copy got a random key. Now the key follows the name while you type it, as in the dialogs that create something ([#12](https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/issues/12)).
    - **Your own key wins:** a key you type yourself is kept; empty the field and it follows the name again.
    - **At most 36 characters:** that is what the dialog's key field allows, so a long name is cut.
    - **Switch:** the **Readable keys** option switches it off.
    - **Tried on a real account:** a data extension and a list were copied, and each copy had the key shown in the dialog.
    - The extension runs no new script for this and needs no new permission.
- **Copy a data extension into the folder it came from**: in Email Studio, the **Copy** dialog of an open data extension or list asks for a location and selected none, so each copy began with a search for the folder, and with **Error: Select a folder** when it was forgotten. Now the folder of the original is selected when the dialog opens ([#12](https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/issues/12)).
    - **How:** the extension reads the path that Email Studio shows above the open data extension or list and clicks through the dialog's folder tree along it: on each folder to open it, which makes Email Studio load its subfolders, and on the name of the last one to select it.
    - **Your choice wins:** a click of yours in the tree ends it, and any other folder can be chosen as before. Nothing is copied until you click **Copy**.
    - **Limits:** folders are found by name; where the path and the tree do not fit, nothing is selected, as before. A folder that cannot be selected, such as **Shared Items**, is left alone.
    - **Tried on a real account:** a data extension in the top folder and one in a shared folder two levels down.
    - The extension runs one more script in Email Studio's frame (`https://*.exacttarget.com/C12/Default.aspx`), where it ran already. It makes no request and needs no new permission. The feature is always on and has no switch.
- **Content Builder, a `<script>` that will be lost is underlined**: Marketing Cloud cuts JavaScript for the browser out of emails, email templates and content blocks when it saves them, the tag and what is in it, and still reports the save as done. The extension now underlines the opening tag of every such `<script>` and says so when you rest the mouse on it, with a link to the page on sfmc.guide that lists what is kept where.
    - **What the note also says:** after the save the editor may still show the tag although the stored content no longer has it, and `runat="server"` may just be missing if server-side JavaScript was meant.
    - **Error** in an email and an email template, also in a block you edit inside an email.
    - **Warning** in a content block on its own (HTML block, code snippet, free form, text block): it may have been meant for a CloudPage, but the block loses the script when it is saved all the same.
    - **Not marked:** server-side scripts (`<script runat="server">`), AMPscript in a script tag, and anything in CloudPages, which keeps scripts for the browser.
- **Content Builder, a warning for HTML tags typed into the text editor**: the **Content** tab of a free form block and a text block is a text editor, not a code editor. A tag typed there, such as `<script>` or `<div>`, is saved as plain text: readers see it as written, and code in it never runs. Marketing Cloud still reports the save as done.
    - **Underlined:** every piece of text that looks like an HTML tag gets a yellow wavy underline.
    - **A note above the editor** names the first such tag, says what happens to it and that HTML and code belong in the HTML Editor tab of the block, with a link to the page on sfmc.guide that lists what is kept where. The extension's icon in the note says under the mouse that the extension added it.
    - **Not marked:** formatting made with the editor's own buttons, comparisons such as `a < b`, and AMPscript in `%%[ ]%%` and `%%= =%%`.
    - **Only a warning:** saving works as before, and the extension adds nothing to the content.
    - The feature is always on and has no switch, and needs no new permission.
- **A wider menu in Email Studio**: the menu on the left of Email Studio was always 236 pixels wide, so long folder names were cut off. Now its right edge can be dragged.
    - **How:** a handle with a dotted grip between the menu and the content, in the place of the bar that collapsed the menu on a click. While it is dragged, a line shows where the edge will be, and the width changes once it is let go: Email Studio's tables lose their rows for a moment whenever they get less room, also when the window is made narrower. Double-click it for Email Studio's own width; with the keyboard, the arrow keys, **Home** and **End** change the width.
    - **Remembered:** the width is kept in Chrome's extension storage on this computer, for every tab and business unit, and a new width applies at once to the other open tabs. Email Studio's own width is not kept.
    - **Limits:** between 170 pixels and 60% of the window.
    - **Hiding and showing the menu:** the button above the menu, which hid it already, shows the icon of a side bar in place of the double arrow. A drag that ends left of 170 pixels hides the menu too, and the menu keeps the width it had. A hidden menu leaves a button with the same icon at the top left, which shows it again; it takes the place of Email Studio's thin bar for that.
    - The page loads two more files of the extension for this, the icons of these two buttons.
    - The extension runs one more script and a stylesheet in Email Studio's frame (`https://*.exacttarget.com/C12/Default.aspx`), where it ran already. It makes no request and needs no new permission. The feature is always on and has no switch.
- **Jump between the data extensions of a folder**: in Email Studio, opening another data extension of the same folder meant going back to the folder first. Now the name of an open data extension in the path above it, and a small arrow after it, list the others of its folder.
    - **What you see:** all data extensions of the folder, sorted by name, the open one in bold, with a search box on top. A click opens the data extension by Email Studio's own route, without loading the page again. The name in the path can be chosen with Tab and opened with **Enter** or **Space**; the arrow keys, **Enter** and **Esc** work in the list.
    - **How:** each time the list is opened, the Marketing Cloud page reads the open data extension (for its folder) and the data extensions of that folder from Marketing Cloud's documented REST API (`data/v1/customobjects`), through the page you are logged in to, 25 at a time and up to six pages at once. Only data extensions, filtered data extensions and synchronized data extensions are kept, as in Email Studio's own list; the channels' own data extensions and Audience Builder's results, which the API also has in the folder, are left out. Only the id and the name of each are passed on to Email Studio's frame, through the background script, which takes the question from Email Studio's frame only.
    - **Limits:** no subfolders, and at most 1,000 data extensions; a folder with more says so.
    - The extension runs one more script and a stylesheet in Email Studio's frame (`https://*.exacttarget.com/C12/Default.aspx`) and one more script on the Marketing Cloud page, where it ran already. It needs no new permission. It uses what `deep-link-email-studio-page.js` tells about the open view, and its route to open one. The feature is always on and has no switch.
- **Search the records of a data extension on every field**: in Contact Builder, the **Records** tab of a data extension searched its primary key fields only, and not at all without a primary key. Now it searches any field.
    - **The menu lists every field:** primary key fields on top, marked with **(primary key)**, then all other fields from A to Z below a line.
    - **Without a primary key** the extension adds the menu that Marketing Cloud leaves out and switches the greyed-out search box on.
    - **How it searches:** values that start with your text, whatever their case. `%` stands for any text and `_` for one character. An apostrophe is treated like `_`.
    - **By type:** a date field takes a year, a month or a day (`2026`, `2026-01`, `2026-01-15`); a boolean field takes `true`, `false`, `1` or `0`; numbers are searched by their first digits.
    - **A hint where you type:** the search box says **Starts with… (% = any text)**, and the extension's icon next to it explains the rest when you rest the mouse on it.
    - **How:** a search on a primary key field stays Marketing Cloud's own request. Its search ignores other fields, so for those the extension sends the request to another address of Marketing Cloud that reads the rows of a data extension, through the page you are logged in to, and hands the answer to Marketing Cloud's own table. Nothing is written.
    - **Limits:** one field at a time, and such a search does not follow the column you sorted by.
    - The feature is always on and has no switch, and needs no new permission.
- **SQL query activity, mistakes underlined while you type**: the query editor of Automation Studio's SQL query activity shows what Marketing Cloud's own check finds, without a click on **Validate Syntax**.
    - **What is found:** mistakes in the SQL, a data extension or system data view that does not exist, and a field that does not exist in it, also for names written with `ENT.` or in brackets.
    - **How:** a moment after you stop typing, the extension sends the query to the request that the **Validate Syntax** button uses, through the page you are logged in to. Nothing is written by it. An answer for text that is no longer in the editor is dropped; an empty query and an unchanged one are not sent.
    - **Where:** a mark next to the line number, and an underline on every place the named field, data extension or view stands in the query, outside text in quotes and comments. Marketing Cloud's hints (a missing `WHERE`, `SELECT *`) are yellow at the line and column they name. Rest the mouse on the underline or on the mark to read Marketing Cloud's message in the extension's box, right at that place.
    - **Status instead of the button:** a status next to the **{ }** button, marked with the extension's icon, says what the check of the text in the editor came to: **Checking…** from the moment you change the text until the answer is shown, **No problems found**, or the counts, such as **1 error** or **2 errors, 1 hint**. It says nothing while the query is empty. Screen readers read it out when it changes.
    - **Validate Syntax is hidden** in the SQL query activity while the extension checks the query, because the status says the same. It stays while the query is empty, which is not checked. The button of the script activity stays.
    - **When Validate Syntax comes back:** when Marketing Cloud gives no usable answer (no connection, an error, an answer that cannot be read), the status says **Could not check** and the button is shown again; the same query is then sent again the next time you stop typing. The button is also back whenever the extension does not check the editor.
    - **Limits:** Marketing Cloud names one unknown field per check and gives no place for errors, so an error it does not tie to a name is marked at the start of the query. The read-only editor of the summary step is not checked.
    - The feature is always on and has no switch, and needs no new permission.
- **Delete in Mobile Studio**: MobileConnect lets no message be deleted, and neither app lets one be deleted from its list. The extension adds this, and with it deletes data on your click for the first time in these apps.
    - **MobileConnect, page of a message:** a **Delete** button in the header.
    - **MobileConnect and MobilePush, list of messages:** a checkbox in front of the name of each row, and a button **Delete selected (n)**. No column is added to the list, so the list itself works as before and a click on the name still opens the message. A click on the checkbox or right next to it never opens the message, and what is ticked is kept when the list is searched, sorted or paged, as long as the message is still shown.
    - **A question first:** a dialog of the extension names every message that will be deleted and, separately, every message that will not, with the reason. Nothing is sent before the click on **Delete n messages**.
    - **Read again, never trusted from the list:** every chosen message is read from Marketing Cloud before the question, and once more right before its delete. A message that changed meanwhile, or has another name than the one shown, is left alone.
    - **Refused, SMS:** a message that belongs to a transactional SMS message. Deleting it would leave that transactional message broken for good (seen on a real account). For this, every transactional SMS message of the business unit is read once per dialog; if they cannot all be read, the message is refused too. Transactional messages that Marketing Cloud says no longer exist are passed over.
    - **Refused, push:** a message triggered by the API that has the name of a transactional push message, and every active push message, however it is sent (make it inactive first). Drafts and inactive ones are deleted.
    - **Refused, both:** a message a journey made, and any message whose answer from Marketing Cloud lacks what the check needs.
    - **A link to the transactional message:** in both apps, a message refused because of a transactional message has the link **Open the transactional message**, which closes the dialog and opens the panel Transactional Messages on that message. Several transactional messages with the same name get a link each, with the key.
    - **A link that looks for the journey:** in both apps, a message a journey made has the link **Find the journey**. Only the click reads the journeys, in all their versions, once for all messages of the dialog; the dialog says how far it is. Every journey version that uses the message gets a link that opens it in a new tab.
    - **A journey's message that no journey uses any more may be deleted:** when the search read every journey version and none names the message, it moves to **Will be deleted**, although it is active (tried on a real account for a push and for an SMS message: the journey was deleted, its message stayed, and deleting it changed nothing else). The list of journeys comes in no fixed order, so it is read again, three times at most, while a version is missing. The journeys are read again right before the delete. If they cannot be read completely, or belong to another business unit than MobilePush is in, the message stays refused. Of push messages, this holds for plain notifications only; an inbox or in-app message of a journey stays refused.
    - **How the journeys are read:** MobilePush may not read journeys, so the Marketing Cloud page reads them for it, page by page, through the page you are logged in to. Nothing is written by it and no new permission is needed.
    - **One after the other:** a delete that fails is shown with what Marketing Cloud said and does not stop the rest; at the end the dialog says how many were deleted and how many failed, and the list is loaded again.
    - **Not tried, and deleted without a special check:** scheduled or keyword-bound SMS messages, and push messages with automations, which the message itself does not show.
    - The extension therefore also runs on `https://mc.<stack>.marketingcloudapps.com/MobileConnectFuel3/` and `…/mobilepush/`, which needs no new permission. The feature is always on and has no switch.
- **Transactional messages, formatting the message:** the code editor of the form for an SMS or push message gets what the other code editors have: the **{ }** button, Shift+Alt+F, and formatting before the form is saved when that option is on. The details, which are only read, are never formatted. For this the formatter is loaded when such a form is opened.
- **Marketing Cloud Next, Handlebars in the content editor**: inside `{{ }}` the extension now helps as it does with AMPscript. Before, everything about Handlebars was left to the editor.
    - **Suggestions:** the helpers Marketing Cloud Next has, while you type a name and on **Ctrl+Space**. A helper is written with a blank after it. After `{{#` only helpers that open a block are offered, and nothing after `{{/`, `{{>` and `{{!`. While the editor shows its own list, ours stays away.
    - **Explanations:** rest the mouse on a helper and the extension's box explains it, with its inputs, an example, a link to its page on sfmc.guide and a note where Marketing Cloud Next differs from Salesforce's documentation. The editor's own box is hidden there, so there are never two. On a field inside `{{ }}`, which only the editor knows, the editor's box stays.
    - **Mistakes underlined:** a helper Marketing Cloud Next does not have, and a helper written in the wrong case (Marketing Cloud Next tells `properCase` from `propercase`), with a one-click fix that also corrects the closing tag of a block.
    - **Blocks:** a block closed with the wrong name is underlined at that name, and a block that is never closed at the name that opens it. An expression without its `}}` and an empty `{{ }}` are underlined at their opening braces. One such mistake no longer hides the others in the same content.
    - **Fields are left alone:** a field that has the name of a helper, such as `add` in `{{uppercase add}}`, is not explained as that helper, and no helper is suggested where a field goes.
    - Nothing changes in Marketing Cloud Engagement.
- **Transactional Messages, the lists of Mobile Studio follow a delete:** when a transactional message was deleted in the panel, also when it is not known whether the delete arrived, closing the panel loads the list of MobilePush or MobileConnect again, whichever shows the messages of that channel.
- **Transactional push, link to its content:** the details and the form of a transactional push message show **Open in Content Builder**, a link to the asset that holds the message, which opens in a new tab. For this the panel reads the business unit you are in once.
- **Links to a Content Builder asset**: Content Builder's address never changes, so an asset could not be sent as a link. Now it can, to anyone who has the extension.
    - **The address names the open asset:** while an asset is open, the address of the Marketing Cloud page ends with `#app/Content%20Builder/ux-tools/<mid>/asset/<id>`, the business unit's MID and the asset's id; back on the list, it is Content Builder's plain address again. The page is not loaded again for this.
    - **Back and Forward:** opening an asset by hand, and closing it, adds an entry to the browser's history. Back from an asset closes it and shows the list again; Forward opens it again, by the search and the click that follow a link, without loading Content Builder anew. You can step back and forward as often as you like: the extension shows such a step itself and keeps it from Marketing Cloud, whose reload of Content Builder made the next Back leave the app. A step to an asset of another business unit is left to Marketing Cloud and gets the dialog. Following a link, and whatever Content Builder does by itself, adds no entry.
    - **Following a link:** opened with the extension, such an address makes Content Builder search for the asset's name and open the row with that id. For this the extension reads the asset's id and name once from Marketing Cloud. Once the asset is open, the search box is emptied again; after a link that could not be followed it keeps the name.
    - **Another business unit:** a link of a business unit other than the one you are in is not searched for. A dialog of the extension names the link's business unit and yours, with **Switch and open** and **Stay here**. Nothing switches without the click.
    - **The dialog comes early and must be answered:** it is shown as soon as the business unit you are in is known, while Marketing Cloud loads behind it. The page is greyed out and blocked until a button is clicked; Escape and a click next to the dialog do not close it. A link is decided once.
    - **The business unit you are in** is taken from Marketing Cloud's API or from the header of the Marketing Cloud page, whichever is known first when the page is loaded. After about 10 seconds without either, it counts as unknown and the link is not followed.
    - **Another account:** when the link's business unit does not exist in the account you are logged in to, or you have no access to it, the dialog says so, with the name of that business unit and of its account if this browser was in it before.
    - **Business units the browser has seen:** for that hint, the extension keeps the ids and names of the business units of each account you open, in Chrome's extension storage on this computer only. The new button **Forget the business units this browser has seen** on the options page deletes the list.
    - **Requests:** on each load of the Marketing Cloud page, the extension reads the list of business units of the account and the business unit you are in, link or not, and it reads the business unit you are in again whenever it writes or follows a link.
    - **Without the extension** the address opens Content Builder as usual.
    - **When it fails:** when the search has not listed the asset after one minute (the first search on a freshly loaded page can take about half a minute), a note of the extension in Content Builder names the asset's id and can be closed. Nothing is tried again.
    - **Limits:** only assets that the business unit's own search lists (not shared content of another business unit); the search lists 30 assets at most, so a very common name can leave the asset out; the asset opens as by a click in the list, not in the editor; Content Builder inside Email Studio's Content tab gets no link.
    - **Tried on a real account:** writing the address, following a link with the search emptied afterwards, the dialog in another business unit, and **Switch and open**.
    - It changes nothing in Marketing Cloud and needs no new permission. The feature is always on and has no switch.
- **Links into Email Studio**: an address of Email Studio only ever opened the section, with an empty page. With the extension it opens the view.
    - **What gets a link:** an open data extension, a folder of data extensions, an open list, and a folder of lists, of groups and of data filters. For each of them, writing the address and following the link from a freshly loaded page were tried on a real account. While one of them is open, the address gets the field `ux-tools=<mid>.r.<view>`, in the address of the Marketing Cloud page and in that of Email Studio's frame; it goes away when nothing more specific than a section is open.
    - **Following a link:** the Marketing Cloud page hands the view to Email Studio's frame, which sets Email Studio's own route once, when Email Studio first says that it listens for what is open. Nothing is done on a clock. The route is set again only when Email Studio then shows another view than the link's, writes the view and takes it away again a split second later (seen on a real account, when its tree puts the first page of the section in place), or drops the route without showing the view, at most 6 times in all. When Email Studio's address holds the route already, setting it would change nothing, so the route is handed to the route reader of Email Studio's own library instead. A click or a key press in Email Studio ends this at once; until then, or until the tries are used up, the address keeps the link.
    - **Another business unit or account:** the same dialog as for links to an asset, which now speaks of "this link" under the heading **Link to another business unit**. **Switch and open** goes to the plain address of the app in the other business unit, for both apps; the link itself is kept in the tab's session storage and taken once by the Marketing Cloud page that opens after the switch, which follows it only when it opens the app of the link. The dialog and **Switch and open** were tried on a real account for the data extension.
    - **Without the extension** the address opens Email Studio at the section.
    - **Limits:** one group, one data filter, All Subscribers, everything in Content, Interactions, Tracking and A/B Testing, and the older pages (such as Admin) get no link, and neither does anything inside a view (paging, sorting, wizard steps, pop-ups). A link names a route from a fixed list only, never an address.
    - It asks nothing new of Marketing Cloud, changes nothing there and needs no new permission. The extension now runs two more scripts in Email Studio's frame (`https://*.exacttarget.com/C12/Default.aspx`), one of them in the page's own script world to see what Email Studio shows. The feature is always on and has no switch.
- **Links into Contact Builder**: the address of the Marketing Cloud page did not follow what was opened in Contact Builder, so nothing in it could be sent as a link. Now it does.
    - **The address names what is open:** Contact Builder's frame tells the Marketing Cloud page its route when it starts and whenever the route changes, and that page writes it into its address in Marketing Cloud's own form, `#app/Contact%20Builder/contactsmeta/admin.html?ux-tools=<mid>%23<route>`, with the business unit's MID. Without a route it is Contact Builder's plain address again. The page is not loaded or routed again for this, and nothing is done on a clock.
    - **Back and Forward:** a route that you open with a click or a key adds an entry to the browser's history, and Back and Forward step through these entries as often as you like. On such a step the extension asks Contact Builder's frame to show the route, by writing it over the route in the frame's own address, and keeps the step from Marketing Cloud, which lost the entries after it (Forward did nothing). The tab highlighted in the bar at the top is set to the one that was highlighted when that route was opened by hand. The first route of a visit, and routes that Contact Builder moves on to by itself, add none.
    - **Works without the extension:** this is the form that Marketing Cloud opens by itself, with the complete Contact Builder interface. The extra field `ux-tools=<mid>` was tried on a real account: the link still opens the data extension.
    - **Another business unit or account:** with the extension, a link whose MID is another business unit gets the same dialog as the links to an asset, with **Switch and open** and **Stay here**; **Switch and open** carries the link across the switch. A link without the field is not checked.
    - **A link from another business unit opens Contact Builder's start page behind the dialog:** seen on a real account, Contact Builder goes back in the browser's history when it is given a data extension that the business unit does not have, and the page with the dialog was gone after about two seconds. So while a link is not known to belong to the business unit the user is in, its route is taken out of the address before Marketing Cloud reads it, and nothing is written into the address until the user is known to be in the right business unit or answered the dialog. **Stay here** leaves plain Contact Builder open, and the address follows it from then on. If the business unit is the right one after all, the link is written back and the page loaded again once, with a pass for exactly that link in the tab's session storage; a pass is removed by the next page whether it fits or not, so there is never a second reload. To know the business unit before Marketing Cloud reads the address, the page keeps the id of the business unit it read last in its local storage (`sfmcUxToolsBusinessUnit`); anything there that is no id counts as unknown. Every load of the Marketing Cloud page reads the business unit anew, link or not, so that what is kept is right after a switch too. The first such link in a browser, and the page after **Switch and open**, are therefore loaded twice. A link pasted into a page that is already open is not held back; there, and when the kept business unit is out of date, the address keeps the link's own MID while Contact Builder shows its route, as before.
    - **When the business unit cannot be read**, the address is written without the field.
    - **What is taken for a route:** letters, digits, `/`, `-`, `_` and `.`, 200 characters at most. Anything else resets the address to Contact Builder's plain one.
    - **Tried on a real account:** the address following the route, the route of a link of another business unit taken out of the address before Marketing Cloud reads it, the dialog, and **Switch and open**, which opens the data extension after the switch.
    - The extension runs one more script in Contact Builder's frame (`https://*.marketingcloudapps.com/contactsmeta/`), where it ran already. It asks nothing new of Marketing Cloud, changes nothing there and needs no new permission. The feature is always on and has no switch.

### Changed

- **Automation Studio's script activity, mark next to the line number:** resting the mouse on the mark of an error or warning opens the extension's box with everything that is wrong on that line, the same box as on an underline. The editor's own small tooltip, which appeared far from the mark in that dialog, is no longer shown in the editors the extension takes over.
- **Links into Email Studio**: the extension stops listening for clicks and key presses in Email Studio once a link was followed or given up, and for loaded scripts once it found Email Studio's state. Nothing else about these links changes.
- **One link in the box of an AMPscript function:** the box that explains a function now links one page only, the sfmc.guide page that fits where you are.
    - **In Marketing Cloud Engagement:** the function's page for Engagement. Where sfmc.guide has none yet (26 rarely used functions, such as the Microsoft Dynamics ones), the page on ampscript.guide.
    - **In Marketing Cloud Next:** the function's page for Next.
    - The link to Salesforce's own documentation is gone from these boxes.
    - In Marketing Cloud Next, the box of an AMPscript function also says what it returns there and shows an example for Next.
    - Comes with the bundled language service, `sfmc-language-lsp` (4.7.0 and 4.8.0) and `ampscript-data` (4.4.0 and 4.5.0).
- **More that the extension knows, from the packages it bundles:** these features were built in the packages below and show up in the code editors without a change in the extension itself.
    - **Marketing Cloud Next, functions it does not have:** an AMPscript function that Marketing Cloud Next does not support gets no explaining box any more; the underline on it says why. (`sfmc-language-lsp` 4.7.0)
    - **Marketing Cloud Next, what was tried on a real account:** the box of an AMPscript function carries a note on how it behaved in a Next email. New or corrected are the notes for `Lookup` and `LookupRows` (as in Engagement), `LookupOrderedRows` (every tried call made the preview fail), `RetrieveSalesforceObjects` (operators and `LIKE`), `StringToDate` and `FormatDate`. (`ampscript-data` 4.5.0 to 4.5.2)
    - **Marketing Cloud Next, Handlebars helpers tried on a real account:** the box of a helper says where it differs from Salesforce's documentation, for example `query` and `queryFirst` (which filters and sortings work for Sales Cloud objects and marketing objects, and that `type="DG"` failed) and `filter` (the documented form made the preview fail). (`handlebars-data` 0.7.0 to 0.8.2)
    - **Marketing Cloud Next, helper names as Next accepts them:** suggestions, boxes and the formatter write `jsonpath`, `propercase` and `timezoneConversion`. The earlier spellings are rejected by Marketing Cloud Next when the email is saved. (`handlebars-data` 0.8.0, `prettier-plugin-sfmc` 2.3.2)
    - **Marketing Cloud Next, two more Handlebars mistakes underlined:** an unfinished expression right before the next one (`{{upp {{x}}`) and a named input without a value (`{{foo bar=}}`), both of which Marketing Cloud Next rejects. (`sfmc-handlebars-parser` 0.2.1, `sfmc-language-lsp` 4.8.3)
    - **SSJS, WSProxy `retrieve`:** its box now says what was measured on data extensions: `like` matches anywhere and ignores case, `equals` with an empty text is rejected, and the columns come back in the order asked for. (`ssjs-data` 2.1.3)
    - **Bundled now:** `sfmc-language-lsp` 4.8.3, `prettier-plugin-sfmc` 2.3.3, `ampscript-data` 4.5.2, `ssjs-data` 2.1.3, `handlebars-data` 0.8.2 and `sfmc-handlebars-parser` 0.2.1.
- **The extension's icon says what it marks:** wherever the extension shows its icon in Marketing Cloud (its boxes and its list of suggestions in the code editors, the status of the SQL check, its buttons, dialogs, menu entry and panel), resting the mouse on the icon now shows one sentence that starts with **SFMC UX Tools:** and says what the extension added or changed at that place. Before, it only named the extension, or said nothing.

### Fixed

- **Format on save and Ctrl+S in Content Builder saved outdated code**: Content Builder saves its own copy of the code, and copies a change from the editor only about half a second after it was made.
    - **Format on save:** the save was let through 0.3 seconds after the formatting, so the code from before the formatting was stored while the editor showed the formatted code as **Saved**.
    - **Ctrl+S:** pressed right after typing, the save could miss the last words.
    - **Now** a save waits until Content Builder says that it has taken over what the editor shows. If it says nothing for three seconds, the save goes through anyway.
- **Formatting:** a short AMPscript expression inside text, such as `%%=v(@code)=%%` in an SMS, stays on one line instead of being spread over three. Comes with the bundled formatter (`prettier-plugin-sfmc` 2.3.1).
- **Suggestions in Marketing Cloud Next:** the extension's icon in the list of suggestions has a column of its own at the right edge. Before, it lay on top of the first suggestion.
- **Delete in MobileConnect:** the checkboxes and the **Delete selected** button were missing when Marketing Cloud opened MobileConnect under an address in small letters, which it does at times. They are there now.
- **Options:** when the options are higher than the popup, only the vertical scroll bar appears. The page now leaves room for it; before, that scroll bar made the page too wide and brought a horizontal one as well.

## [1.0.0] - 2026-11-20

First release in the Chrome Web Store.

### Changed

- Chrome 122 or newer is required.
- Email Studio and CloudPages are named as covered: both open Content Builder's code view, where the extension already works.
- The toolbar icon is no longer greyed out, and a click on it opens the options.
- The options are twice as wide and show their settings in two columns, so that they fit the popup without scrolling.
- The options end with a copyright note and a link to the issues on GitHub for questions and problems.
- The editor theme follows the system's light or dark mode until a theme is chosen in the options; "Like the system" is the new default there.
- The gear button below the code editor, which opens Marketing Cloud's own editor menu, is hidden while the browser's context menu is chosen (the default), and comes back with the option "Marketing Cloud's menu".

### Added

- **Marketing Cloud Next, content editor**: the code editor of an email made with **Create with HTML**, and of the **HTML** component in emails, landing pages and their content blocks, gets explanations of AMPscript on hover, parameter help, errors and warnings with quick fixes, and formatting on **Shift+Alt+F**. The hover covers all 64 AMPscript functions of Marketing Cloud Next with parameters, an example and links: it says more than the editor's own one-sentence box for the 41 functions the editor explains, and it is the only explanation for the 23 functions added with API version 68 (`Base64Encode`, `MD5`, `SHA256`, `RegExMatch`, `LookupRows`, `DatePart`, …), which the editor does not explain. Explanation and parameter help also cover the 27 functions that the editor's own list of suggestions does not offer (the README names them). AMPscript is checked for Marketing Cloud Next: server-side JavaScript and AMPscript functions that only Engagement has are underlined, and the box of such a function gives the reason alone, without its description. Handlebars is left to the editor, which explains its helpers itself and knows more of them than the bundled language service: the extension shows no explanation and no warning for a helper. AMPscript functions are suggested while a name is typed and on **Ctrl+Space**, all 64 that Marketing Cloud Next has, in a list that carries the extension's icon; the editor's own picker, which only opens when `%%=` or `%%[` is typed and lacks 27 of them, is left alone, and our list stays away while it is open. While the mouse is on AMPscript, the editor's own, shorter explanation is hidden and ours is shown; on a Handlebars helper the editor's stays. The editor's own colours are left as they are too; the extension adds no theme and no format on save there. The extension therefore also runs on `https://*.lightning.force.com/cmsAuthor/contentEditor.app`.
- **SSJS completions in the code editor**: inside `<script runat="server">`, Marketing Cloud's functions and objects, the JavaScript built-ins that work in SSJS and the functions declared in the content are suggested while you type and on **Ctrl+Space**. A name is found by its full path (`Platform.Function.Loo`) or by the name alone (`Loo`). The start of an object leads through it one level at a time, in any spelling: `plat` offers `Platform`, `platform.` offers `Platform.Function`, `Platform.Response`, …, and only the last level lists the functions.
- **TypeScript for SSJS**: the extension now understands the types of server-side JavaScript, as the SFMC Language Service extension for VS Code does. After a dot, the completions are the members of the value in front of it, also for your own variables (`var de = DataExtension.Init("x"); de.Rows.` offers `Add`, `Retrieve`, …). Hover and parameter help work for your own functions, variables and the methods of a value. Type errors, such as a method that a value does not have, are underlined. **Ctrl+click** / **Cmd+click** also goes to the declaration of a variable. This part is loaded into a Content Builder page only once it shows a code editor, for which the extension needs Chrome's `scripting` permission; it still makes no network requests.
- **Documentation on hover**: resting the mouse on an AMPscript function, keyword or variable, or on one of Marketing Cloud's SSJS functions, shows its parameters, return value, an example and links to the documentation. The box looks like the hover of VS Code, with the same colours for function names, parameters and types. Every box of the extension, hover and parameter help alike, carries the extension's small icon in its top right corner, to tell it from a box of Marketing Cloud's own; for this the pages with a code editor may load that one file of the extension.
- **Parameter help**: inside the brackets of an AMPscript function or of one of Marketing Cloud's SSJS functions, a box lists the parameters, marks the one that is being typed and says what it is for.
- **Errors and warnings**: AMPscript and SSJS are checked while you type. What will not work is underlined, red for errors and yellow for warnings, and resting the mouse on it says why.
- **Formatting**: the **{ }** button in the editor's toolbar and **Shift+Alt+F** format the whole content of the code editor, AMPscript, SSJS, HTML, CSS and browser JavaScript, with the bundled `prettier-plugin-sfmc` and the settings of the SFMC Language Service extension for VS Code.
- **Format on save**: an option, off by default. When it is on, the code is formatted before Marketing Cloud saves it.
- **Save with Ctrl+S / Cmd+S** in the code editor, which does what Marketing Cloud's Save button does.
- **Quick fixes**: the box of an error or warning offers the fixes the language service knows, as buttons; **Ctrl+.** / **Cmd+.** opens them at the cursor.
- **Go to definition**: **Ctrl+click** / **Cmd+click** on the name of a function declared in the content's SSJS jumps to its declaration.
- **JavaScript completions in browser scripts**: inside a `<script>` that runs in the browser, the names used in the content's browser scripts, JavaScript's keywords and the usual globals are suggested. Marketing Cloud's server-side names stay out of browser scripts, and SSJS gets the names of its own scripts and its keywords in the same way.
- **Colours in Automation Studio's script activity**: the code editor of that dialog, and the read-only one on its summary step, show server-side JavaScript, AMPscript, personalisation strings and the HTML around them in the same colours as Content Builder, in both editor themes. Until now the whole script had one colour and the script tag was marked as an error. The extension therefore also runs on `https://*.marketingcloudapps.com/AutomationStudioFuel3/`, which needs no new permission.
- **Completions in Automation Studio's script activity**: the editor of that dialog suggests AMPscript, SSJS and browser JavaScript like the code view of Content Builder, while you type and on **Ctrl+Space**. That editor has no popup for suggestions, so the extension shows its own, with the same look and keys: the arrow keys, **Page Up**/**Page Down**, **Home** and **End** move, **Enter**, **Tab** or a click picks, **Esc** closes. The read-only editor on the summary step has none.
- **Hovers, parameter help, errors and warnings, quick fixes and go to definition in Automation Studio's script activity**: the editor of that dialog explains the name under the mouse, shows a function's parameters while you type a call, underlines what the language service objects to and notes it next to the line number, offers quick fixes as buttons and on **Ctrl+.** / **Cmd+.**, and jumps to a declaration on **Ctrl+click** / **Cmd+click**, all as in Content Builder. The TypeScript-backed part is loaded there on demand too. The read-only editor on the summary step explains and underlines, but offers no fixes and no parameter help.
- **Formatting in Automation Studio's script activity**: a **{ }** button next to **Validate Syntax**, and **Shift+Alt+F**, format the script like the code view of Content Builder, in one step for **Ctrl+Z**; the line endings of the script stay as they are. With **format on save** switched on, the script is also formatted when you click **Next**, before the dialog takes it over for its summary and for **Finish**. **Ctrl+S** is not part of that dialog, which saves at the end of its wizard.
- **Theme and formatting in Automation Studio's SQL query activity**: the query editor of that dialog follows the editor theme, light or dark, and keeps Marketing Cloud's SQL colouring. A **{ }** button next to **Validate Syntax**, and **Shift+Alt+F**, format the query as T-SQL with the bundled `prettier-plugin-sfmc`, in one step for **Ctrl+Z**; with **format on save** switched on, a click on **Next** formats it first.
- **CloudPages code resources**: a JavaScript, CSS, JSON, XML or RSS resource is coloured as what it is; until now the editor showed it as HTML, which left it without colours. A JavaScript resource is completed like a browser script. **{ }** and **Shift+Alt+F** format JavaScript, CSS and JSON resources with the formatter for that language; a resource that mixes its own code with AMPscript or a server-side script is left as it is, and XML, RSS and text resources have no format button. AMPscript and server-side scripts inside a resource keep their colours and features.
- **Readable keys**: the dialogs that create an SQL query, script, filter, import, data extract or file transfer activity in Automation Studio, a new automation (its key is on the Summary tab), and a data extension in Contact Builder, get their external key filled from the name while you type it, instead of the random key Marketing Cloud uses when the field is left empty. Spaces become underscores, accents are dropped (`ö` becomes `o`), and of the rest only letters, digits, underscores and hyphens stay; the key is cut to the length its field allows. Email Studio's dialog for a new data extension is covered as well, for which the extension now also runs on `https://*.exacttarget.com/C12/Default.aspx`; Chrome asks to accept that when the extension is updated. In Contact Builder, a name or key pasted with the mouse into the dialog for a new data extension is now taken over (Marketing Cloud ignores it and, for the key, creates a random one); this fix also works with readable keys switched off. The key field there is lifted from the 36 characters its dialog allows to the 200 Marketing Cloud accepts. A key you type yourself is kept, the key of something that already exists is never touched, and the option "Readable keys" switches it off. The extension therefore also runs on `https://*.marketingcloudapps.com/contactsmeta/`, which needs no new permission.
- **Readable keys in Journey Builder**: a new journey of any kind is saved with a key made from its name instead of the random one Journey Builder makes up; the key of a journey cannot be changed later. The Event Definition Key of a new API event, which Journey Builder only shows, becomes a field that starts with a key made from the event's name, and the key a transactional journey asks for is filled in from the journey's name. A key that another journey or event already has gets `_2`, `_3`, … at its end, because Marketing Cloud would otherwise store a second journey with the same key as a new version of the first; for this the extension asks Journey Builder's own server whether a key is free; this question, and the same one in Content Builder, are the only requests it makes. Existing journeys and events, later versions of a journey and entry events of other kinds are left alone. The extension therefore also runs on `https://jbinteractions.<stack>.marketingcloudapps.com`, which needs no new permission.
- **Journey names**: Journey Builder calls every new journey "New Journey" with the date and time and hands that name on to its API event. Saving, validating, testing or activating a journey that still has this name is held back and the name field opens instead. The option "Journey names" switches this off.
- **Readable keys in Setup**: the pages that create a sender profile, a send classification, a delivery profile, a file location, a role or a user get their external key from the name, for which the extension now also runs on `https://*.exacttarget.com/Content/Administration/SendManagement/`, `…/Roles/RoleDetails.aspx` and `…/EmployeeDetails.aspx`. The key of a new user follows the username (the login) and keeps its dots and its `@`.
- **Readable keys in Content Builder**: the dialog that saves a new content block gets its Customer Key filled from the name. A new email message (HTML, template-based or text only), whose page has no key field, is saved with a key made from its name instead of the random one Marketing Cloud makes up. Keys of content are cut to the 36 characters Marketing Cloud takes. A key that other content already has gets `_2`, `_3`, … at its end, for emails and for blocks whose key came from the name, because Marketing Cloud refuses a key that is taken; for this the extension asks Content Builder's own server whether a key is free. Existing content, a key typed by hand and all other kinds of content are left alone.
- **Transactional Messages**: transactional SMS, push and OTT messages exist in Marketing Cloud's API only. The Mobile Studio menu gets an entry **Transactional Messages**, marked with the extension's icon, which opens a panel with a list per channel and the details of a message on a click. A message can be deleted from its details, after a question that names it; right before deleting, the panel reads the message again and deletes nothing if it is no longer the one shown, as after a change of the business unit in another tab. Messages that were deleted are left out of the lists. A **New … message** button opens a form with the fields of the channel; its key follows the name, the code and keyword fields offer what the business unit has, the app and content fields of a push message open a list of the apps and of Content Builder's push messages that narrows down while you type, and what Marketing Cloud refuses is shown in the form. An **Edit** button in the details opens the same form for a message that exists; only what was changed is sent, the message is read again before saving and left alone if it changed meanwhile, and what Marketing Cloud holds after saving is compared with what was sent. Creating, changing and deleting were tried on real SMS and push messages. The lists are read completely, 100 messages per request, and kept in memory: they are read again only after a message was created, changed or deleted in the panel, on the **Refresh** button, or after a reload of the page. They can be searched and sorted, show 50 messages per page and local dates, scroll below column headings that stay in place, and get the columns code and keyword (SMS) or app and content (push), which the panel reads once per message in the background. The details have plain labels and the names of a push message's app and content; the code and keyword of an SMS message are two lists, the second following the first; push has the status Draft as well; an SMS message can switch on link shortening. The OTT tab is built from Salesforce's documentation without a test account and says so, with a link to the issues on GitHub. The extension therefore also runs on `https://mc.<stack>.exacttarget.com/cloud/`, and asks Marketing Cloud's own server there for these lists and details. The feature is always on and has no switch. The options keep a group **Preview features** for unfinished features, shown by Alt+click on the © sign; it holds none at the moment (`PREVIEW.md`).
- **Transactional messages, show by status**: a list next to the search box of each channel narrows the messages to one status. It offers **All** and every status that occurs, each with its number ("All (249)", "Active (237)", "Inactive (1)", "Draft (11)"), works together with search, sorting and the pages, and is kept per tab. The numbers are counted again whenever the list is read again; a chosen status that no message has any more gives way to **All**. No request is made for it.
- **Transactional SMS messages, settings of the account**: the form of an SMS message reads the MobileConnect settings of the account once (`legacy/v1/beta/mobile/account/@default`), and again after **Refresh**. If "Salesforce Link Shortening and Tracking" is switched off there, the two boxes for shortening and tracking links cannot be ticked and a line below them says so; a box that is ticked on a stored message stays usable so that it can be unticked. If the account has a send blockout window, the form says above the message that messages may be held back during it. Neither changes what is sent, and settings that cannot be read leave the form as it was.
- **Transactional push messages, list of apps**: in the panel **Transactional Messages**, the apps to choose from are sorted by name.
- **Transactional push messages, list of contents**: the contents to choose from are sorted by name. An entry also names its folder, when it was last changed and by whom, and is found by typing the name of its folder. Without the folders, which are read once, the entries are shown without them.
- **Transactional push messages, what the content says**: the details of a push message show the title, subtitle and message of its content, read from Content Builder and shown as text.
- **Transactional push messages, custom keys**: the form has one field for every custom key of the chosen app, below **App**. Marketing Cloud only accepts custom keys that the chosen app defines. Key names are never typed, only their values. An emptied key is taken out, an untouched form still sends nothing, and the details list the custom keys with their values.
- **Transactional push messages, custom keys the app no longer has**: a message can still hold a custom key that was removed from its app afterwards, and Marketing Cloud then refuses to save it. The **Push** list marks such a message with a warning sign in the **App** column, the details show a warning box that names the keys, and the form prints them in a red box instead of fields and says they will be removed when the message is saved. Saving removes them, also when nothing else was changed, and so does choosing another app that lacks them; choosing an app that has them brings them back. Right before such a save the list of apps is read again: if the keys of the app changed meanwhile, or the list cannot be read, nothing is saved and the form says so. If the app is not known, nothing is marked or removed.
- **Transactional messages, links into Mobile Studio**: the details of a push message have a link **Open this app's settings in MobilePush** next to the app, also shown in the warnings about custom keys, where the custom keys of an app are set up. The details of an SMS message have a link **Open this code in MobileConnect** next to the code, once the list of codes names it. Both open in a new tab.
- **Transactional SMS, add a keyword on the way**: below the keyword list, the form links to the chosen code in MobileConnect, and a **Reload keywords** button reads the codes and keywords again, keeps what is chosen and sends nothing. If they cannot be read, the lists stay as they were and a line says so.
- **Transactional push messages, apps without push credentials**: an app that MobilePush greys out, because it has neither Android credentials nor a working iOS key or certificate, is greyed out in the list of apps and cannot be chosen; a typed or pasted ID of such an app is refused in the form. The app a message already has can always be kept. If it cannot be read which apps have credentials, none is greyed out.
- **Transactional SMS, personalization**: a button below the message opens a list of the attributes the business unit added to MobileConnect Demographics and inserts `%%Name%%` at the cursor. Without such attributes the button is not shown.
- **Transactional SMS, length**: a line below the message counts its characters, those of the GSM extension table as two, and says how many are not in the GSM alphabet and whether the length depends on personalization. **Show non-GSM characters** marks them in the code editor until the message is changed.
- **Transactional messages, seen on a real account**: the folder names of contents, the texts of a push content, the list for personalization and saving custom keys were seen answering on a real account, tried with the same requests the panel sends, not by clicking through the panel itself.
- **A code editor for the text of a transactional SMS**: in the form of the panel **Transactional Messages**, the message of an SMS is written in a code editor like the code view of Content Builder, with colours for AMPscript, suggestions while you type and on **Ctrl+Space**, explanations on hover, parameter help and underlined mistakes, in the editor theme chosen in the options. **Tab** moves on to the next field, **Esc** closes an open list of suggestions and leaves the form open, **Ctrl+S** does nothing; there is no formatting. If the editor cannot be loaded, the plain text field stays. For this the extension bundles CodeMirror 5.65.21 and loads it, with its colouring and language scripts, into the Marketing Cloud page only when an SMS form is opened. The forms for push and OTT are unchanged.
- **Transactional messages, names first**: reviewed by the owner and changed as follows.
    - The details of a push message show the name of its app and of its content first, and the ID or key after it. Without a name, only the ID or key is shown.
    - In the form, the **App** and **Content** fields show the name. A small line below shows the ID or key, which is still what is sent.
    - A typed ID or key from the list, or a full name that exactly one entry has, stands for that entry. Anything else is sent as typed, and the line says "not in the list – sent as typed".
    - A form that is opened and saved untouched still sends nothing.
- **Transactional OTT messages, list of contents**: the **Content** field works like the one of push.
    - It offers the mobile messages of Content Builder that are written for something other than push, SMS or in-app, each with what it is written for.
    - How a WhatsApp message is marked there is not known, and that OTT contents are such messages is not verified.
    - If there is none, the list says so and the field takes a typed key.
    - The mobile messages are read once for push and OTT together.
    - **Sender ID** stays a plain field: the list of WhatsApp senders was empty on our account.
- **Transactional SMS, the message in the details**: the details show the text of an SMS in the code editor, read-only, with colours and explanations on hover. It is as tall as the text up to a limit, and plain text stays if the editor cannot be loaded.
- **Transactional SMS, order of codes and keywords**: both lists of the form are in alphabetical order.
- **Transactional SMS, link to the setup**: "Setup > MobileConnect" in the notes about link shortening and the send blockout window is a link to MobileConnect's administration, in a new tab.
- **Transactional messages, no saved logins in the forms**: the fields of the three forms are named `sms_…`, `push_…` and `ott_…` instead of bare names such as `name`, so that password managers leave them alone. What is sent is unchanged.
- **Transactional messages, Esc keeps the panel open**: **Esc** closes an open list or box inside the panel, never the panel itself; the **×** closes it.
- **Transactional messages, details that cannot be read**: once nothing more is being read, the note says how many details could not be read instead of "details 9 of 10", and the columns code, keyword, app and content can be sorted; such messages sort as empty.
- **Transactional messages, listed but not found**: a message whose details Marketing Cloud answers with 404 (seen for an SMS message whose mobile message was deleted) is left out of the list once the list, read once more, still holds it. It is remembered in the extension's local storage by its kind, key and dates, at most 200 of them, and left out of later lists without a request; a change of the message or a new one under the same key shows it again. A 404 from another business unit, chosen in another tab, is not remembered.
- **Readable keys for data filters**: the dialog of Email Studio that saves a new data filter gets its External Key from the name.
- **Readable keys for triggered sends**: the page of Email Studio that creates a triggered send gets its External Key from the name, for which the extension now also runs on `https://*.exacttarget.com/Content/Interactions/TriggeredSendConfiguration.aspx`.
- **The key of a journey, to see and to copy**: the details below a journey's name get an entry **Key**. For a journey that was never saved it is a field that shows the key made from the name and takes a key of your own; the details open by themselves so that it is seen. For a saved journey it shows the key as text, which one click marks for copying, also with readable keys switched off.

### Fixed

- The Event Definition Key field of a new API event now looks like the Activity Name field next to it.
- Setup, new or existing user: the browser's password manager no longer fills a saved login into the Username, External Key and password fields of the user page. The option "Saved logins on Setup's user pages" switches this off.
- Setup, new or existing user: a saved login that Chrome or LastPass fills into a field of the user page is taken out again, and LastPass, 1Password, Bitwarden and Dashlane are told to skip the fields. Chrome still shows its list of saved logins at the password fields.
- Setup, new user: a saved login that a password manager puts into the External Key field, at any time, is replaced by the key made from the username; a key typed by hand stays.
- Automation Studio's script activity: the underline of an error or warning no longer disappears on the line the cursor is on.
- Automation Studio: the name typed for an automation is kept when you click elsewhere, for example on **Save**, instead of being dropped unless **Done** was clicked first.

## [0.3.0]

### Added

- **AMPscript completions in the code editor** of Content Builder: functions, keywords, personalisation strings and the variables of the current content are suggested while you type and on **Ctrl+Space**. Picking a function inserts its name and the opening bracket. The suggestions come from the bundled `sfmc-language-lsp` 4.4.0 language service. Server-side JavaScript has no completions yet.

- **Editor themes**: the code editor of Content Builder is shown in the colours of Visual Studio Code's **Light Modern** theme, or in **Dark Modern** if you choose that in the extension's options. This covers the whole editor (background, line numbers, selection, HTML, CSS and JavaScript) and replaces the themes of Marketing Cloud's own menu.

### Changed

- A right-click in the code editor now opens the browser's own context menu (copy, paste, spell check, …) instead of Marketing Cloud's menu. Marketing Cloud's menu (source formatting, word wrap, line numbers) can be switched back on in the extension's options. The setting is stored with Chrome's `storage` permission, which needs no confirmation.
- The extension now has a build step. To load it unpacked, run `npm run build` and pick `dist/extension` instead of `src`.

## [0.2.0]

### Added

- **AMPscript colours in the code editor** of Content Builder and other Marketing Cloud apps that use the same editor: keywords, functions, variables, strings, numbers and comments inside `%%[ ... ]%%` blocks, `%%= ... =%%` expressions and `<script runat="server" language="ampscript">` tags.
- **SSJS colours in the code editor**: inside `<script runat="server">`, Marketing Cloud's objects (`Platform`, `DataExtension`, `Variable`, …), its global functions (`Write()`, `Stringify()`, …) and the functions behind `Platform.Function.` are coloured.
- Personalisation strings (`%%name%%`) are coloured, and their closing `%%` is never mistaken for the start of AMPscript.

### Changed

- The **Select all** button no longer depends on the language of the Marketing Cloud user interface. It recognises the dialog by its structure, so it also appears in German and other languages, and in the dialog for editing a component.
- The extension now also runs on Content Builder (`content-builder.<stack>.marketingcloudapps.com`), where the code editor lives. Chrome asks existing users to confirm this additional site access.
- Chrome 111 or newer is required.

## [0.1.0]

### Added

- **Select all** / **Deselect all** button in the Scope bar of the Installed Packages component dialog.
