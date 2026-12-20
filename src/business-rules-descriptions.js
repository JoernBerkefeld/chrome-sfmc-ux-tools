/*
 * SFMC UX Tools — what each of Marketing Cloud's business rules does, in the extension's own words.
 *
 * Marketing Cloud hands out a description with every business rule, in English only, often
 * written for Salesforce staff and sometimes out of date. The panel of business-rules.js and the
 * comparison of business-rules-all.js show these texts instead, in the language of the user, and
 * keep Marketing Cloud's own description on hover. They say what the description means for the
 * user; where it is wrong or outdated, they say only what is left of it. A rule that is not listed
 * here, or whose description was empty, keeps Marketing Cloud's text.
 *
 * Entries are found by the rule's name as Marketing Cloud spells it, compared without case; never
 * by the text of the description.
 */
(() => {
    'use strict';

    // the texts in the language of the user, from text.js. They are looked up when they are read,
    // not here: this script runs before the language is known
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsBusinessRuleDescriptions = {
        sourceViewMode: () =>
            t('Lets users see and edit the HTML of a content area of a template-based email.'),
        documentLibrary: () =>
            t('Adds a document library of 100 MB for files such as Word, Excel or PDF documents.'),
        fullHTMLPaste: () =>
            t(
                'Lets users create emails by pasting their own HTML instead of using a template. Needed to create custom templates.',
            ),
        fromEmailManagement: () =>
            t(
                'Has no effect: a freely typed From Name before a send is no longer allowed, to prevent spoofing.',
            ),
        eventID: () =>
            t(
                'Lets an API caller give a send its own job ID, which can then be used to read the tracking data in bulk, for example to link an email to a CRM campaign.',
            ),
        contentUpload: () => t('Lets users upload files to the image and document libraries.'),
        forwardToAFriend: () =>
            t(
                'Turns on Forward to a Friend for emails made from pasted HTML. The value 2 turns on an enhanced version, for the Subs04 platform only.',
            ),
        contentLocking: () => t('Lets users lock content against changes.'),
        multiPartMIME: () =>
            t(
                'Adds an option to the send that sends the text and the HTML version of an email together; the receiving mail server picks which to show.',
            ),
        multiUserConnect: () => t('Allows the account more than 5 users.'),
        fTPImport: () =>
            t(
                'Lets users import lists from the FTP server instead of from their computer; meant for large lists.',
            ),
        profileAccess: () =>
            t(
                'Adds profile management to the navigation. How many profile attributes the account may have is set by the rule AvailableProfileAttributes.',
            ),
        hTMLPasteRichMedia: () =>
            t('Lets users embed rich media in emails made from their own HTML.'),
        localUnsub: () =>
            t(
                'The master unsubscribe list, on by default. Only the Deliverability team may turn it off. The quality ACCTINFO_UNSUB_LIST_OFF removes the list-level unsubscribe option and its text.',
            ),
        listSegmentationViaSampling: () =>
            t(
                'Lets users split a list by a random sample, for tests. Meant to be used together with ListSegmentationViaAttributes.',
            ),
        dupSubCheck: () =>
            t(
                'Makes sure a subscriber who is on several of the lists of a send gets the email only once. It should be on in every account.',
            ),
        dynamicContent: () =>
            t(
                'Lets users add dynamic content rules to the content areas of template-based emails.',
            ),
        selectTrackingUsers: () =>
            t(
                'Lets the user who manages users choose, during a send, which users may see the tracking of that send.',
            ),
        listSegmentationViaAttributes: () =>
            t(
                'Lets users split a list by rules on attribute values, for example all subscribers from one state.',
            ),
        freeFormOrientation: () =>
            t(
                'A special template layout without fixed content areas. Marketing Cloud says no more.',
            ),
        surveys: () => t('Adds the survey library.'),
        emailTextLineLength: () =>
            t('Breaks the lines of text emails after 65 characters instead of 80.'),
        textEmailWrapControl: () =>
            t('Lets users turn off the line breaks of text emails, or set their own line length.'),
        subListConfirm: () =>
            t(
                'Adds a guide to the list page that sets up a double opt-in email: new subscribers join the list only after they clicked a link. Works only for lists filled by a sign-up form on a website.',
            ),
        trackingForTextEmails: () =>
            t(
                'Tracks the clicks on links in text emails. Opens cannot be tracked in text emails, and readers see the tracking address around each link.',
            ),
        availableProfileAttributes: () =>
            t(
                'The number of profile attributes the account may have, used with ProfileAccess. They are sold in blocks of ten.',
            ),
        dynamicLookup: () =>
            t(
                'Fills a content area by the value of an attribute that names the content to show, for example a different block per state.',
            ),
        emailChangeOfAddress: () =>
            t('Records changes of email addresses and adds them to the bulk export.'),
        toolTipsMenu: () => t('No longer used.'),
        datagenceUser: () => t('A custom setting; Marketing Cloud says nothing more about it.'),
        toolTipsApp: () => t('No longer used.'),
        singleSubListConfirm: () =>
            t(
                'Adds a guide to the list page that sets up a confirmation email for new subscribers. Works only for lists filled by a sign-up form on a website.',
            ),
        substitutionLookup: () =>
            t(
                'Lets users put a placeholder in an email that is replaced by text from an uploaded file; the same text for every subscriber.',
            ),
        listSegmentationCopy: () =>
            t(
                'Lets list splitting copy the subscribers to the new list instead of moving them, so that the original list stays complete. Not meant for tests.',
            ),
        largeListClient: () =>
            t(
                'Opens the Subscribers page faster by not counting the subscribers of each list; Details shows the counts.',
            ),
        websiteCollectionTool: () =>
            t('Sample code for a sign-up form on a website, handed out by Salesforce.'),
        listSegmentationRefresh: () =>
            t(
                'Adds an option to the list details to run its split rule again, without writing it anew.',
            ),
        listSegmentationOneStep: () =>
            t(
                'Skips the step in which users confirm the counts of a list split: the subscribers are moved or copied right away.',
            ),
        segmentationRuleOperatorToggle: () =>
            t('Lets users combine the rules of a list split or of dynamic content with AND or OR.'),
        redirectEmailSends: () =>
            t(
                'Lets users send the emails of a list, built with the real data of each subscriber, to one single email address.',
            ),
        conversionTracking: () =>
            t(
                'Tracks the visits and conversions on your website that come from your emails. Needs setup on the website.',
            ),
        replyMailManagement: () =>
            t(
                'Handles replies to emails automatically: answers them, unsubscribes senders who ask for it, and passes on questions. Needs setup by Salesforce after it is turned on.',
            ),
        aPI: () =>
            t('The old XML API, out of service since October 2018. Should not be turned on.'),
        mTAIPAffinity: () => t('Sends from a private IP address.'),
        childrenBusinessRules: () =>
            t(
                'Gives new Lock & Publish accounts the same features as the account that manages them.',
            ),
        encryptedImports: () => t('Lets users import files encrypted with GPG.'),
        multiFromConnect: () =>
            t(
                'Offers the names and addresses of the users as From Name and Reply address, in a list.',
            ),
        segmentationSend: () =>
            t(
                'Lets users send to part of a list during the send, without making a new list. The history of the subscribers stays with the original list.',
            ),
        updateEmailChangeOfAddressOnImport: () =>
            t(
                'Used with EmailChangeOfAddress: imports skip email addresses that were changed. This makes imports much slower.',
            ),
        sFIntegration: () => t('Connects the account with Salesforce.'),
        lPJobSendLimit: () =>
            t(
                'Lets the managing account limit how many sends a Lock & Publish account may make per week.',
            ),
        dynamicContentMultiAttributes: () =>
            t(
                'Lets users build dynamic content rules from several attributes, joined with AND or OR.',
            ),
        unsubLinkCheck: () =>
            t(
                'Checks that an email holds an unsubscribe link. The value 1, the default, logs a warning and sends anyway; the value 2 stops the send.',
            ),
        specialLinkParams: () =>
            t(
                'Adds the parameters a web analytics tool needs to every link of an email at send time.',
            ),
        folderDetailView: () => t('Shows the folder and details view in the old navigation.'),
        sendSpeedGovernor: () =>
            t(
                'Adds an option to the send to limit how many emails go out per hour, or to send only between set hours. The rate is an upper limit, not a promise.',
            ),
        iNTERNATIONALIZATION: () =>
            t('Offers the unsubscribe and profile pages in French, German, Italian and Spanish.'),
        maxSubJobCount: () =>
            t(
                'Sends faster, two or three times the usual speed. Puts load on the system, tracking above all.',
            ),
        unicodeSupport: () =>
            t(
                'Lets emails and subscriber pages use any language and script, with the email headers encoded to match.',
            ),
        extendedAttributes: () =>
            t(
                'Keeps some attributes out of sight in the user interface, while they can still be used.',
            ),
        externalSendIntegration: () =>
            t('Adds a link for sends to an outside website, whose full address goes into quality.'),
        wrapHttpGetUrls: () =>
            t(
                'Tracks the links in content that an email loads with HTTPGet. Quality holds how many HTTPGet calls an email may make; more than 100 slows down sends.',
            ),
        subs04: () => t('Runs the account on the Subs04 platform.'),
        listSuppression: () =>
            t('Lets users exclude subscribers from a send by the lists or groups they are in.'),
        groupAccess: () => t('Gives the account access to groups.'),
        reportingAccess: () => t('Gives the account access to reports.'),
        bCCEmail: () => t('Lets users add one BCC recipient to every email sent.'),
        bounceHost: () => t('Sets the server that other mail servers send bounces to.'),
        physicalAddressSuppression: () =>
            t('Lets users send emails without the placeholders for the physical address.'),
        deliverabilityByDomainReport: () =>
            t('Gives access to the report of deliverability by domain.'),
        allSubscribersAccess: () => t('Gives limited access to the list All Subscribers.'),
        additionalEmailAttributes: () => t('Adds more attributes to emails.'),
        extendedTaskScheduling: () => t('Adds more options for scheduling tasks.'),
        commentedEmailAddress: () => t('Allows comments in email addresses.'),
        oMM2: () => t('Sends mail with the newer send engine.'),
        mAXIMUM_HEADER_FOOTER_COUNT: () =>
            t(
                'How many headers and footers the account may have together; 10 when the rule is missing.',
            ),
        rEPRESENTATIVE_IMAGE_REPOSITORY: () =>
            t('Stores images in folders named after their categories.'),
        dOMAIN_KEY_SIGNING: () =>
            t('Signs the emails with DomainKeys for receiving domains that check them.'),
        requireSecureCookies: () =>
            t('Allows only secure cookies when users work in Marketing Cloud.'),
        enhancedFTP: () => t('Gives the account an FTP folder of its own.'),
        pPOIntegration: () => t('Lets emails take in content from an outside website.'),
        extendedSearch: () =>
            t('Turns on an extended search in an old version of the application.'),
        contentCreationV2: () => t('Turns on version 2 of the email and template editor.'),
        sLOT_SERVICE_IMPORT: () => t('Runs imports through a newer import service.'),
        globalAttributes: () => t('Lets users use global attributes.'),
        gOODMAIL_IMPRINTING: () =>
            t('Marks emails with Goodmail for receiving domains that support it.'),
        pERSONALIZATION_DEFAULT: () =>
            t(
                'Lets users set a default value for a personalization string, for the whole account.',
            ),
        dISPLAY_BLOCK_BOUNCE_CATEGORY: () =>
            t(
                'Shows block bounces as a category of their own in the job details of tracking. When off, they count as soft bounces.',
            ),
        rAZOR_ORIENTATION: () => t('Turns on a newer handling of layouts in an old editor.'),
        tRIGGERED_SENDS: () => t('Turns triggered sends on or off.'),
        iNTERACTIONS: () => t('Gives access to Interactions, the forerunner of Automation Studio.'),
        aDVANCED_LIBRARIES: () => t('Turns on the newer view of the image and document libraries.'),
        lIBRARY_UPLOAD_METHOD: () =>
            t('Data picks where uploaded images and documents are stored.'),
        mSCRMIntegration: () =>
            t('Connects the account with Microsoft Dynamics CRM version 4 only, not 2011.'),
        mAX_EMBEDDED_URL_LENGTH_HTML: () =>
            t(
                'The longest target address that is kept inside tracked links of HTML emails. Quality holds the length; when it is empty or below 0, there is no limit.',
            ),
        mAX_EMBEDDED_URL_LENGTH_TEXT: () =>
            t(
                'The longest target address that is kept inside tracked links of text emails. Quality holds the length; when it is empty or below 0, there is no limit.',
            ),
        wRAP_FORMS: () => t('Tracks the addresses that forms in emails send to.'),
        dATA_EXTRACT: () =>
            t(
                'Lets users extract data on demand. Needs the rules WebServices and FTPImport as well.',
            ),
        gLOBAL_UNSUBSCRIBE: () =>
            t(
                'Sorts the global unsubscribe list into categories, to tell more about why an import of a subscriber on it failed.',
            ),
        eMC: () => t('Gives access to a custom page for sending emails.'),
        uI_SETTINGS: () => t('Gives access to the settings of the user interface.'),
        iNTERACTIONS_SENDS: () => t('Turns sends from Interactions on or off.'),
        dynamicEmailBasePage: () => t('Turns on advanced content management.'),
        cAMPAIGNS: () => t('Gives access to programs. Other business rules are needed as well.'),
        cUSTOM_OBJECTS: () => t('Gives access to data extensions.'),
        sECURE_LINK_WRAPPING: () =>
            t(
                'Wraps the links of emails in a secure way. Must be on with quality 1; changing it needs the approval of Salesforce’s security team.',
            ),
        hTTPGet_UI: () => t('Adds a way to insert HTTPGet calls in the editor.'),
        mESSAGE_FUNCTIONS: () => t('Turns message functions on or off.'),
        vOICE_SEND: () => t('Turns on voice messages.'),
        sMS_SEND: () => t('Turns on SMS messages.'),
        eMBEDDED_AD_SUPPORT: () => t('Tracks the ads embedded in emails.'),
        tIME_ZONE_AWARENESS: () => t('Turns on time zone handling.'),
        pRIMARY_NAVIGATION_SETTING: () => t('Gives access to the setting of the main navigation.'),
        mICROSITES: () => t('Turns on microsites.'),
        sUBSCRIBER_KEY: () =>
            t('Lets the account identify subscribers by a key other than their email address.'),
        sUBSCRIBER_LIST_LEVEL_ATTRIBUTES: () =>
            t('Lets attributes of a subscriber hold a different value on each list.'),
        oBJECT_EXTENSION: () => t('Gives access to object extensions.'),
        fILE_TRANSFER_LOCATIONS: () =>
            t('Lets users manage the locations that files are read from and written to.'),
        aCTIVITIES: () => t('Gives access to activities in Interactions.'),
        sEND_TIME_FILTERING: () =>
            t('Shows the part of the send page where users exclude subscribers by conditions.'),
        aSYNC_API: () =>
            t(
                'No longer needed for the asynchronous API. Used to handle triggered send calls asynchronously.',
            ),
        wINDOWS_LIVE: () => t('Turns on Windows Live sign-in for microsite pages.'),
        eNHANCED_TESTING: () => t('Lets users work with test objects.'),
        iMPORT_SEQUENCING: () => t('Imports files one after another, in order.'),
        cUSTOM_HOME_PAGE: () =>
            t('Lets the account set its own home page; its address goes into quality.'),
        pERSONALIZED_URLS: () => t('Turns on personalized addresses for microsite pages.'),
        pORTFOLIO_ACCESS: () => t('Gives access to Portfolio, the old file library.'),
        dATA_EXTRACT_ACTIVITY: () => t('Lets users run data extracts as activities.'),
        eNHANCED_SENDER_PROFILE: () =>
            t('Allows AMPscript in the From Name and From Email of sender profiles.'),
        qUERY_ACTIVITY: () =>
            t(
                'Gives access to SQL query activities. A query stops after 30 minutes; quality can raise this to at most 120 minutes, with Salesforce’s approval.',
            ),
        pRODUCT_ALERTING: () => t('Gives access to product alerts.'),
        lIVE_CONTENT: () => t('Gives access to live content such as ads and coupons.'),
        tRANSFER_ENCODE_EMAIL_BODY: () =>
            t('Encodes the body of emails at send time, so that long lines need not be broken.'),
        eNTITY_TAGGING: () => t('Lets users tag items.'),
        tRACKING2: () => t('Gives access to the newer tracking.'),
        sYSTEM_DATA_VIEWS: () => t('Lets SQL query activities read the system data views.'),
        tEMPLATE_UPDATING: () => t('Updates emails when the template they are built on changes.'),
        rEPORT_ACTIVITY: () => t('Lets users run reports as activities.'),
        fILTERING: () => t('Turns on Filtering 2.0.'),
        dATA_PRIVACY: () =>
            t(
                'Hides all stored data that identifies a subscriber, such as email address and name; only the subscriber key stays.',
            ),
        mESSAGE_PRIORITY: () =>
            t(
                'Lets users give triggered sends a priority of high, medium or low; medium by default.',
            ),
        triggeredSend_To_DataExtension: () =>
            t('Lets triggered sends use a data extension as their source.'),
        sENDER_HEADER: () => t('Lets users set the Sender header in sender profiles.'),
        sEND_LOGGING: () => t('Turns on send logging.'),
        dATA_EXTENSION_RETENTION_POLICIES: () =>
            t('Lets users set how long data extensions keep their data.'),
        aSYNC_TRIGGERED_SEND_PRE_VALIDATION: () =>
            t('Checks asynchronous triggered send calls before they run.'),
        eMAIL_DATA_SOURCE: () =>
            t('Sets where the email address comes from in sends to data extensions.'),
        lOG_DATA_EXTENSION_IMPORT_ERRORS: () =>
            t('Writes the errors of data extension imports into a table.'),
        lINK_TRACKING_DISABLED: () => t('Turns off the tracking of links for the account.'),
        pIVOTAL_VERACITY_INTEGRATION: () =>
            t('A temporary switch for the Pivotal Veracity integration.'),
        sF_DXN: () => t('Allows data extensions in accounts connected with Salesforce.'),
        sMS_MO_ADV: () => t('Turns on the advanced settings of incoming SMS.'),
        sMS_MO_WIZ: () => t('Turns on the guides for setting up incoming SMS.'),
        aLWAYS_ON_TRIGGERED_SENDS: () => t('Turns on always-on triggered sends.'),
        sMS_MO_SHARED: () => t('Turns on keywords on shared short codes for incoming SMS.'),
        mEASURE: () => t('Lets users create and change measures.'),
        iMPRESSION_REGION_TRACKING: () =>
            t('Tracks the clicks per marked region of the content of an email.'),
        p3P_HEADER_SERVING: () =>
            t(
                'Sends a P3P privacy header with opens; some browsers need it for cookies or scripts when the application is embedded.',
            ),
        dYNAMIC_TEXT_CONTENT: () => t('Allows dynamic content in text emails.'),
        dYNAMIC_ATTRIBUTE: () => t('Lets users create and change dynamic attributes.'),
        aRCHIVE_EMAIL: () => t('Turns on the archiving of sent emails.'),
        tRIGGERED_SEND_SUBSCRIBER_ERROR_THRESHOLD: () =>
            t('How many subscriber errors in a row put a triggered send into an error state.'),
        aGENCY_CREATE_ALLOW_EDITIONS: () =>
            t('Lets an agency create accounts and choose their edition.'),
        eMAIL_ATTACHMENTS: () => t('Lets users attach files to emails.'),
        pUBLICATION_LISTS: () => t('Turns on publication lists.'),
        sPAM_ASSASSIN: () => t('Turns on the content check with SpamAssassin.'),
        eNHANCED_FTP_UPLOAD: () =>
            t('Lets the subscriber import guide use the account’s own FTP folder for uploads.'),
        sKIP_LIST_CERT: () =>
            t('Lets the subscriber import guide skip the confirmation that subscribers opted in.'),
        cUSTOM_NAVIGATION: () => t('Lets the account add its own tabs to the navigation.'),
        sUBSCRIBER_LEVEL_PRIVATE_DOMAIN: () =>
            t(
                'Lets each subscriber get their own private domain for links and headers, and their own character set. Quality names the attribute or data extension field that holds the key of that domain.',
            ),
        rOLE_BASED_ACCESS_CONTROL: () => t('Turns on roles and permissions in finer steps.'),
        aUDIENCE: () => t('Turns on audiences.'),
        dATA_RETENTION: () =>
            t(
                'Shows data retention in the administration. Quality overrides how many months data is kept; 18 by default.',
            ),
        pROGRAMS_30: () => t('Turns on the actions of Programs 3.0.'),
        sOCIAL_NETWORKING: () => t('Turns on social forwarding.'),
        gRID_FILTER_GROUP: () => t('Lets users filter and group the lists of the user interface.'),
        lIST_CLASSIFY: () =>
            t('Links a list type with a send classification, which decides how imports behave.'),
        allow_Blank_File_Processing: () =>
            t(
                'Lets an empty file be imported without an error. Quality “stop” ends the import right away; “continue” goes on, which empties the data extension of an overwrite import.',
            ),
        eDITOR_ALT_HTML_GEN: () =>
            t(
                'Lets the editor build the HTML of content areas itself instead of leaving it to the browser.',
            ),
        vOICE_SEND_TRANSFER: () => t('Allows calls to be passed on from voice sends.'),
        cUSTOM_RETURN_PATH_HEADER: () =>
            t(
                'Allows another Return-Path header, for receiving domains that show it instead of From.',
            ),
        oVERRIDE_ENCODING: () => t('Lets the account choose the encoding of files.'),
        pROFILE_LINK_CHECK: () => t('Checks that an email holds a link to the profile center.'),
        cONVERT_DATETIME_IN_API: () => t('Turns dates of the API into local time. On by default.'),
        dEFAULT_NULL_REPRESENTATION_ON_IMPORTS: () =>
            t(
                'Lets import files mark an empty value with a keyword, which quality holds. Empty text fields are then imported as empty text, not as no value.',
            ),
        fUNCTION_DATASOURCE: () => t('Allows functions from more data sources.'),
        sAVE_EMAIL_AS_TEMPLATE: () => t('Lets users save emails as templates.'),
        jOB_LOGGING: () => t('Turns on the logging of jobs.'),
        dEFAULT_EOL_REPRESENTATION_ON_IMPORTS: () =>
            t(
                'Lets import files mark the end of a line with a keyword, which quality holds, so that fields may hold line breaks without quotes.',
            ),
        sTATIC_CONTENT_EMAIL: () =>
            t(
                'Lets users create emails that are sent exactly as they are: no checks, no placeholders replaced.',
            ),
        tEXT_ONLY_EMAIL: () => t('Lets users create emails of plain text only.'),
        aTTRIBUTESET: () => t('Turns on attribute sets.'),
        eMAIL_APPROVAL: () => t('Turns on the approval of emails.'),
        eNHANCED_AUTHENTICATION: () =>
            t(
                'Turns on the newer security policies for logins, set by permissions; otherwise the old user name and password rules apply.',
            ),
        friendlyReplyTo: () =>
            t('Puts a readable email address into the Return-Path header of outgoing mail.'),
        sF_DEDUPE: () =>
            t('Offers the removal of duplicate recipients on the send page in Salesforce.'),
        oRACLE_INTEGRATION: () => t('Connects the account with Oracle CRM.'),
        tEMPLATE_UI: () => t('Turns on a newer view for email templates.'),
        dATA_EXTENSION_IMPORT_REMOVE_DUPLICATES: () =>
            t(
                'Removes duplicate rows from data extension imports. With quality “UI”, users can turn this off for each import.',
            ),
        lOCALIZATION: () =>
            t('Lets each business unit change its own language and region settings.'),
        tWITTER_AMP_SCRIPT: () => t('Turns on the AMPscript functions for Twitter.'),
        lIVE_CONTENT_TRANSACTION_KEY_OVERRIDE: () =>
            t('Lets users rename the attribute _TransactionKey used by live content.'),
        lIST_OPTIMIZATION: () =>
            t('Loads the list of lists faster by reading their counts quicker.'),
        pROGRAM_MINUTE_SUPPORT: () =>
            t(
                'Lets programs repeat every few minutes; quality holds the shortest gap in minutes. Needs Salesforce’s approval.',
            ),
        cREATE_FILER_FOLDERS: () => t('Creates the file folders when a new account is set up.'),
        sMIME_SIGNING: () => t('Allows emails to be signed with S/MIME.'),
        dESIGNATE_TRACKING_FOLDER: () =>
            t('Lets users choose a folder for the tracking results of their sends.'),
        ent1FolderSupport: () =>
            t(
                'Lets users of older enterprise accounts publish emails to subfolders of the shared email folder.',
            ),
        sUBSTITUTION_FORMAT_BY_NAME: () => t('Formats attributes by their name.'),
        rEPLY_ADDRESS_TRANSLATION: () => t('Turns reply addresses into anonymous ones and back.'),
        eNTERPRISE_CREATE_ALLOW_EDITIONS: () =>
            t('Lets enterprise accounts create child accounts and choose their edition.'),
        aPP_LANDING_PAGES: () => t('Lets users create landing pages of the type Application Page.'),
        pERSON_MODEL: () =>
            t(
                'Turns on an older data model for people, addresses, attributes, relationships and lists.',
            ),
        jOB_LEVEL_PRIVATE_DOMAIN: () =>
            t('Lets each send pick its private domain, through the delivery profile.'),
        pRESERVE_REPLY_ATTACHMENTS: () =>
            t('Keeps the attachments of incoming replies and passes them on where needed.'),
        nEW_SUBSCRIBER_LISTING_PAGES: () =>
            t('Uses newer pages for subscribers, lists, groups and publication lists.'),
        aPI_ACCESS_VALIDATION: () =>
            t('Checks the permissions of API users for each object and operation.'),
        fILTER_INBOUND_SPAM: () =>
            t(
                'Filters spam out of incoming replies and other incoming mail. May need setup by Salesforce.',
            ),
        eNTERPRISE_ATTRIBUTE_OPTIMIZATIONS: () =>
            t(
                'Creates new attributes with default values faster, for enterprise accounts with many subscribers. Needs the matching version of imports, or imports may fail.',
            ),
        iNLINE_GROUP_PROPERTIES: () =>
            t('Shows the properties of groups on the page instead of in a pop-up.'),
        iMPORT_API_CREATE_SUBSCRIBER: () =>
            t('Runs subscribers created through the API through the bulk import.'),
        sLOTSERVICE_HONOR_DAYLIGHT_SAVING: () =>
            t('Moves the next run of repeating programs when daylight saving time starts or ends.'),
        sERVER_SIDE_JS_ACTIVITY: () =>
            t('Turns on script activities, which run server-side JavaScript.'),
        pERSONALIZATION_MENU_CUSTOM_OBJECT: () =>
            t('Lets users pick data extensions for an email in the editor.'),
        bURST_SEND: () =>
            t(
                'Allows burst sending: sends with the highest priority, which get more sending capacity.',
            ),
        aUDIENCE_BUILDER: () => t('Turns on Audience Builder and its activities.'),
        pULSE_EVENTS: () => t('Turns on pulse events.'),
        sF_USE_SEND_CLASSIFICATIONS: () =>
            t(
                'Lets users pick the sender from send classifications on the send page in Salesforce.',
            ),
        aBTesting: () => t('Shows the A/B test button.'),
        iNBOX_PREVIEW: () => t('Turns on the inbox preview.'),
        mANUAL_SEED: () => t('Turns on manual seed lists.'),
        iP_WHITELIST: () => t('Lets the account manage its list of allowed IP addresses.'),
        sSJS_STRICT_NULL: () =>
            t('Makes server-side JavaScript fail when it reads a property of null or undefined.'),
        dATA_FACTORY_UTILITY: () => t('Turns on the data factory utility.'),
        sYNCH_DEFAULT_SENDERPROFILE_ACCOUNTPROFILE: () =>
            t(
                'Keeps the From name and address of the default sender profile equal to those of the account.',
            ),
        dELAYED_DELIVERY: () => t('Turns on sends with a later delivery.'),
        sAML_SSO: () => t('Lets users log in through an outside identity provider, with SAML.'),
        uRL_SHORTENER: () => t('Turns on the link shortener.'),
        dATA_EXPORT_CONTROLS: () =>
            t(
                'Turns on security features for data exports, such as a list of allowed email addresses.',
            ),
        sTATS_STREAMING: () => t('Streams the account’s statistics.'),
        multi_Language_Support: () => t('Turns on support for several languages.'),
        iD_VALIDATION: () =>
            t(
                'Asks users for a second proof of identity when they log in from an IP address that is not allowed.',
            ),
        cONTEXTUAL_SUPPRESSION_LISTS: () => t('Gives access to auto-suppression lists.'),
        vALIDATE_SOAP_RESPONSES: () => t('Makes the answers of the SOAP API meet a strict schema.'),
        dISPLAY_ADDRESS_BAR_ON_POPUPS: () =>
            t('Asks the browser to show the address bar on pop-up windows. Off by default.'),
        hTTPGET_DEFAULT_CHARSET: () =>
            t('The character set HTTPGet uses when the answer names none.'),
        sECURE_EMAIL_ADDRESS: () =>
            t(
                'Stores tokens instead of email addresses, which an outside service turns into addresses at send time.',
            ),
        contacts: () => t('Turns on contacts.'),
        hubReporting: () => t('Turns on reports in the hub.'),
        pAUSE_RESUME_SEND: () => t('Lets users pause and resume sends.'),
        eNFORCE_EMAIL_ACCESS_PERMISSION: () =>
            t('Checks the email access permission when users log in to Email Studio.'),
        uSE_TIME_SERIES_HOURLY_STATS_ADAPTER: () =>
            t('Reads the statistics of social pages from a newer service.'),
        cUSTOM_SUBSTITUTION_STRINGS_VALIDATION: () =>
            t('Lets the account define its own placeholders, which are checked at send time.'),
        aPPROVALS: () => t('Gives access to approvals.'),
        sOCIAL_PAGES_PACKAGING: () => t('Turns on the basic package of social pages.'),
        iNTERACTION_STUDIO: () => t('Turns on Interaction Studio.'),
        cUSTOM_GEAR: () => t('Lets users create custom gear.'),
        sEND_MULTIPLE_DATA_EXTENSIONS: () => t('Lets one send go to several data extensions.'),
        lIMIT_MAX_PW_LOCKOUT_OPTION: () =>
            t('Limits the choices for how many failed logins lock a user.'),
        gROUP_EXPRESSION: () =>
            t('Lets data filters mix AND and OR. Should be on in every account.'),
        aLLOW_MOBILE_LAYOUTS: () => t('Shows mobile layouts in the user interface.'),
        fILE_TRIGGER: () => t('Turns on file triggers in Automation Studio.'),
        mOBILE_AUTOMATIONS: () => t('Gives access to mobile activities in Automation Studio.'),
        aNTIVIRUS_SCAN_UPLOADS: () =>
            t('Scans uploaded files for viruses before they are accepted.'),
        cOM_IGO_CK_PRODUCTS: () =>
            t(
                'Lists the predictive features of the account, as a comma-separated list in quality.',
            ),
        iMH_ONLY: () => t('Sends users of an old login address on to the newer one.'),
        hX_INSTALL: () => t('Lets users install apps from HubExchange.'),
        aUTO_ASSIGN_BUSINESS_UNIT: () =>
            t('Assigns subscribers to business units when they are added to the enterprise.'),
        rMM_STORE_CONVERSATIONS: () =>
            t('Stores the conversations of reply mail management in a data extension.'),
        mESSAGE_VOLUME_LIMIT: () => t('How many emails and SMS the account may send per day.'),
        eNABLE_CAMPAIGNS_CHATTER: () => t('Connects campaigns with Salesforce Chatter.'),
        rMM_NDR_TOSENDER: () =>
            t(
                'Tells the sender of a reply that it could not be delivered when the recipient is unknown.',
            ),
        aLT_CAMPAIGN_START: () => t('Shows programs in a different order at their start.'),
        dOMAIN_BASED_DELIVERY: () => t('Controls delivery for each receiving domain.'),
        eNABLE_SEND_LOG: () => t('Turns on the send log.'),
        rMM_GROUPBY_WORDCOLLECTION: () =>
            t('Lets reply mail management group its rules by whole lists of words.'),
        hIVE_QUERY_ACTIVITY: () => t('Turns on Hive query activities.'),
        bLACKOUT_DATES: () => t('Turns on blackout dates, on which nothing is sent.'),
        jAPAN_COMPACT_HTML: () => t('Turns on the checks for Japanese feature phones.'),
        mSCRM_Integration_2K: () =>
            t('Connects the account with Microsoft Dynamics CRM 2011 and 2013, not version 4.'),
        aNONYMOUS_EMAIL_OPT_IN: () => t('Lets people subscribe by sending a blank email.'),
        dECO_MAIL_SUPPORT: () =>
            t('Adds options for a device preference attribute and matching data extension fields.'),
        cONTENT_REPOSITORY: () => t('Gives access to the content repository.'),
        dISABLE_ENCRYPTED_PASSWORD: () =>
            t(
                'Stops storing encrypted passwords, so that the stored ones can be deleted for good.',
            ),
        xRL: () => t('Turns on cross-channel resource locators (XRL).'),
        eDITOR_OPT_IN: () =>
            t(
                'Shows a banner that offers the newer editor and content management in Email Studio.',
            ),
        eNCRYPTED_DATA_SENDING: () =>
            t('Allows sends to encrypted email addresses and phone numbers.'),
        eNABLE_CAMPAIGNS_CONTENT_APPROVAL: () => t('Shows the content approval tab in campaigns.'),
        sENDABLE_DE_MAPPING_RESTRICTION: () =>
            t(
                'Does not allow Subscriber ID when a sendable data extension is linked to subscribers.',
            ),
        dATA_CONNECTOR: () =>
            t('Syncs data with an outside system, named in quality; only Salesforce so far.'),
        eNABLE_DYNAMIC_REPLYTO: () => t('Turns on a dynamic Reply-To.'),
        dMARC_FWD_REPLY_REWRITE: () =>
            t(
                'Rewrites the From and From Name headers of forwarded replies. Data 1 turns it on, 2 forces it off.',
            ),
        mOBILE_CONTACTS_OPTIN: () => t('Moves the account to the newer contact pages.'),
        cONTENT_PREMIUM: () => t('Turns on the premium features of the content editor.'),
        bUSINESS_UNIT_LIMIT: () =>
            t(
                'How many business units the enterprise account may have, held in quality: 0 means the parent account alone. Off, or on with an empty quality, means no limit.',
            ),
        jB_SFIntegration: () => t('Turns on the Salesforce activities in Journey Builder.'),
        dISABLE_CUSTOM_ROLE_CREATION: () =>
            t(
                'Stops users from creating custom roles and from changing the permissions of standard roles.',
            ),
        dISABLE_SHARED_OBJECTS: () =>
            t(
                'Stops sharing items such as emails, data extensions, lists and templates across business units, in the application and through the API.',
            ),
        iMAGE_EDITOR_OPT_IN: () =>
            t(
                'When on, the account agreed that images are sent to a third party for editing. When off, the image editor is hidden.',
            ),
        dISABLE_APPROVALS_FEATURES: () =>
            t(
                'Controls the approval features, such as approvals of emails, content and campaigns.',
            ),
        jOB_ATTRIBUTES: () => t('Adds more attributes to sends.'),
        sEND_MANAGEMENT: () => t('Gives access to advanced send options.'),
        sALESFORCE_CONNECTEDAPP: () =>
            t('Lets the account connect with Salesforce through a connected app.'),
        sEND_FLOW_V2: () => t('Turns on the newer flow for sending emails.'),
        wEBHOOKS: () => t('Turns on webhooks. Needs StatsStreaming and SecureLinkWrapping.'),
        pREDICTIVE_AB_TESTING: () => t('Turns on predictive A/B tests.'),
        sMTP_REST_SENDS: () => t('Turns sends through SMTP and REST on or off.'),
        sMS_DISABLE_IMMEDIATE_UNSUBSCRIBE: () => t('Turns off the immediate unsubscribe for SMS.'),
        sMS_DISABLE_DISCONNECTFILE_UNSUBSCRIBE: () =>
            t('Turns off the unsubscribe of disconnected phone numbers for SMS.'),
        tILE_BASED_DASHBOARD: () => t('Shows the home page of Marketing Cloud with tiles.'),
        aPPROVALS_SSO_NOTIFICATIONS: () =>
            t(
                'Puts a single sign-on link into approval notification emails instead of the Marketing Cloud link.',
            ),
        dISABLE_GLOBAL_SHARING: () => t('Stops users from sharing items with all business units.'),
        gLOBAL_NAVIGATION: () =>
            t(
                'Lets users log in only through a Salesforce org, and moves most user management out of Marketing Cloud. Needs further setup on an existing account.',
            ),
        aNALYTICS_ENGINE_EXPERIENCE: () =>
            t('Shows the newer tiles on the home page of Marketing Cloud.'),
        dYNAMIC_CONTENT_VARIATIONS_PREVIEW: () =>
            t(
                'Shows a report of how many versions of dynamic content an email produces. The emails are built for it but never sent.',
            ),
        bYPASS_JB_TS_LOCKDOWN: () =>
            t('Unlocks the old triggered send page for the triggered sends of Journey Builder.'),
        sALESFORCE_COMMUNITYSUPPORT: () => t('Lets the account work with Salesforce communities.'),
        cONTENT_BUILDER_SHARING: () =>
            t('Lets users share content and folders in Content Builder.'),
        sOAP_Authorization: () =>
            t(
                'Checks the permissions of SOAP API calls. Data: 0 enforces only, 1 logs everything, 2 logs failures, 3 logs failures and enforces. Should not be changed without Salesforce.',
            ),
        uNIQUE_MEMBER_SUBDOMAIN: () =>
            t('A subdomain that identifies the account on shared domains; for new accounts only.'),
        salesforce_DMP: () => t('Lets the account use Salesforce DMP.'),
        vERIFY_SEND_DOMAIN: () =>
            t('Every sending domain of the business unit must be verified before it can be used.'),
        gOOGLE_ANALYTICS_INTEGRATION: () => t('Connects the account with Google Analytics.'),
        sECURITY_CONTEXT_OAUTH: () => t('Shows the option Security Context in key management.'),
        sOAP_AUTH_ENFORCEMENT: () =>
            t(
                'Controls the logging and blocking of SOAP API calls made on behalf of another user, by the values in quality.',
            ),
        vERIFY_AKAMAI_REQUEST: () =>
            t('Checks that files requested from the content network belong to the account.'),
        qUERY_DE_SHARING_VALIDATION_DEFERMENT_ENDDATE: () =>
            t(
                'Puts off, up to the date in quality, the check that data extensions read with ENT. in a query are shared with the business unit.',
            ),
        mC_HOMEPAGE_LIGHTNING_ENABLED: () =>
            t('Allows the newer Lightning home page of Marketing Cloud to be turned off.'),
        cREATE_INTERNAL_PACKAGES: () =>
            t(
                'For Salesforce only: lets the account create packages with access to internal resources.',
            ),
        aUDIT_LOGGING_PREMIUM: () => t('Turns on the premium features of the audit log.'),
        dISABLE_DOMAIN_WHITELIST: () =>
            t('Turns off the check of allowed domains for redirects from pages and forms.'),
        aPI_AUTHENTICATION: () =>
            t(
                'Data 1 turns it on. With quality SoapUsernameDisabled, the SOAP API refuses logins with user name and password. Should not be changed without Salesforce.',
            ),
        mOBILE_PUSH_SECURE_REGISTRATION: () =>
            t('Checks the registrations of devices for MobilePush apps.'),
        pUBLISH_PACKAGES: () =>
            t('Lets users publish installed packages, so that other accounts can install them.'),
        cREATE_LEGACY_PACKAGES: () =>
            t('Lets users create packages of the old kind, version 1, in Installed Packages.'),
        mOBILE_PUSH_IN_APP: () => t('Turns on in-app messages for MobilePush.'),
        bATCH_PERSONALIZATION: () =>
            t('Lets users create and use batch personalization activities.'),
        lINE_RETRIEVE_PROFILE: () =>
            t(
                'When off, the LINE profile data of followers is stored anonymously; when on, it is stored as it is.',
            ),
        lINE_JB_SENDACTIVITY: () => t('Turns on LINE messages in Journey Builder.'),
        mOBILE_PUSH_LEGACY: () =>
            t('Turns on the old MobilePush features in Journey Builder and the user interface.'),
        mC_SETUP_APP: () => t('Turns on the newer Setup of Marketing Cloud.'),
        dATORAMA_INTEGRATION: () => t('Turns on the data activity for the Datorama integration.'),
        mULTI_BOUNCE_DOMAIN_SUPPORT: () => t('Allows several bounce domains in one email send.'),
        kEY_STORE_PROVIDER: () =>
            t('Sets, in quality, where the account’s encryption keys are kept.'),
        sFTPMaxUsers: () => t('How many FTP users the account may have.'),
        c2C_ENABLED: () =>
            t('Beta: prepares the parent account for authentication between clouds.'),
        iC_EMAILFORM: () => t('Lets users use interactive content in emails.'),
        tAGS_NAME_MODE: () => t('Stores the names of tags on items instead of their IDs.'),
        aMPSCRIPT_ENT_LEVEL_DE_SHARING: () =>
            t(
                'Checks the sharing of data extensions at the enterprise level in AMPscript functions.',
            ),
        einsteinDataPooling: () =>
            t('Keeps the account’s data out of the shared pool that trains Einstein models.'),
        mOBILE_PUSH_INAPP_BEHAVIORAL_TRIGGER: () =>
            t('Turns on behavioral triggers for in-app messages.'),
        gOOGLE_AMP_FOR_EMAIL: () =>
            t('Turns on AMP for Email in Content Builder. Needs Salesforce’s approval.'),
        hONOR_JB_DEFAULT_MOBILENUMBER_SETTING: () =>
            t(
                'Follows the Journey Builder setting and passes the mobile number on with the subscriber.',
            ),
        cHAT_MESSAGING_PILOT: () =>
            t('Turns on pilot features of chat messaging, such as WhatsApp in Journey Builder.'),
        cHAT_MESSAGING: () => t('Turns on chat messaging in Marketing Cloud.'),
        aLLOW_ET_KEY: () => t('Allows the old Marketing Cloud key in file transfer activities.'),
        mOBILE_PUSH_ENGAGEMENT_WAIT: () =>
            t('Turns on waiting for engagement with push messages in Journey Builder.'),
        mOBILE_PUSH_INAPP_EVENT_MANAGEMENT: () =>
            t('Turns on event management for in-app messages.'),
        eNABLE_AUTOMATION_TRIGGER_SOURCE: () =>
            t('Turns on automations as a trigger source; for beta customers.'),
        aSYNCAPI_PERMISSION_CHECK: () =>
            t(
                'Checks the permissions of asynchronous API calls. Data: 0 off, 1 logs everything, 2 logs failures, 3 logs failures and enforces, 4 enforces only. Should not be changed without Salesforce.',
            ),
        wEBCOLLECT: () =>
            t('Allows WebCollect forms; meant to phase out the old landing pages and microsites.'),
        cHAT_MESSAGING_WHATSAPP_DIRECT: () =>
            t('Turns on the direct WhatsApp features of chat messaging.'),
        pUSH_JB_SEND_WINDOW: () => t('Turns on send windows for push messages in Journey Builder.'),
        sDE_SHARE_PERMISSION_CHECK_ENABLED_AMPSCRIPT: () =>
            t(
                'Checks the permissions when AMPscript reads a synchronized data extension. On by default.',
            ),
        sDE_SHARE_PERMISSION_CHECK_ENABLED_QUERYACTIVITY: () =>
            t(
                'Checks the permissions when a query activity reads a synchronized data extension. On by default.',
            ),
        cHAT_MESSAGING_UCP_PROVISIONING: () =>
            t('Turns on chat messaging through the registration of WhatsApp products.'),
        sMS_DLT_TEMPLATES: () => t('Turns on DLT templates for SMS.'),
        sMS_LINK_TRACKING_AND_SHORTENING: () => t('Turns on tracked and shortened links in SMS.'),
        jB_DISABLE_SMS_FALLBACK_DEFAULT: () =>
            t('Turns off the SMS fallback for new journeys by default.'),
        jB_HTS_DEFAULT: () => t('Turns on high-throughput sending for new journeys by default.'),
        sMS_LINK_SHORTENING_WITH_HEADER: () =>
            t('Turns on tracked and shortened links in SMS, with a header.'),
        sMS_JB_MMS_ENABLED: () => t('Allows MMS in the SMS activity of Journey Builder.'),
        mCE_Transformation: () =>
            t('Shows a start screen about Marketing Cloud on Core when users log in.'),
    };
})();
