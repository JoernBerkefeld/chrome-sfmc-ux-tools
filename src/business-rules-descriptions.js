/*
 * SFMC UX Tools — what each of Marketing Cloud's business rules does, in the language of the user.
 *
 * Marketing Cloud hands out a description with every business rule, in English only, often
 * written for Salesforce staff and sometimes out of date. The panel of business-rules.js and the
 * comparison of business-rules-all.js show these texts instead, in the language of the user, and
 * keep Marketing Cloud's own description on hover. Some are the extension's own words, which say
 * what the description means for the user. The others are Marketing Cloud's description as it is,
 * listed so that it is translated: their own words are still to be decided, rule by rule. A rule
 * that is not listed here, or whose description was empty, keeps Marketing Cloud's text.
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
            t(
                'It allows a user to view and edit the HTML of a Content Box in while Modifying Text in a template.',
            ),
        documentLibrary: () =>
            t(
                'Adds a Document Library directory to the Reference Library tool set. It provides 100MB of space for Word, Excel, PDF etc file storage.',
            ),
        fullHTMLPaste: () =>
            t(
                'Adds a third option for creating emails which allows users to paste their own HTML rather than using a template. Required to create custom templates.',
            ),
        fromEmailManagement: () =>
            t(
                'Ignore this business rule. Because of spoofing and other liabilities, we no longer allow users to type free form text into the From Name field prior to sending. This is not an available feature in any circumstance.',
            ),
        eventID: () =>
            t(
                'Primarily used in conjunction with the API, allows a customer to supply their own "jobid" at send time which can be used in the Bulk Tracking API call to extract tracking information. This is useful to connect an ExactTarget email to a CRM system campaign.',
            ),
        contentUpload: () => t('Lets users upload files to the image and document libraries.'),
        forwardToAFriend: () =>
            t(
                'Enables the forward to a friend feature for HTML Paste. Specify a value of 2 for enhanced functionality (Subs04 only).',
            ),
        contentLocking: () => t('Lets users lock content against changes.'),
        multiPartMIME: () =>
            t(
                'An optional check box during the send process. When selected the system will send both a text and HTML version of the email and allow the receiving server decide which to deliver.',
            ),
        multiUserConnect: () => t('Utilized to allow more than 5 users access to the account.'),
        fTPImport: () =>
            t(
                'Recommended for lists over 30,000, this feature enables users to import lists off the FTP server instead of their desktops.',
            ),
        profileAccess: () =>
            t(
                'Adds Profile Management to the left-hand navigation and folder structure. The rate card allows up to 10 fields so please change the Available_Profile_Attributes below.',
            ),
        hTMLPasteRichMedia: () =>
            t(
                'For customers that create emails from their own HTML and would like to embed rich media.',
            ),
        localUnsub: () =>
            t(
                'Also known as the Master Unsubscribe list, this is now the system default and cannot be deactivated without permission from the Deliverability department. The input quality ACCTINFO_UNSUB_LIST_OFF will deactivate the local or list level unsubscribe box & text.',
            ),
        listSegmentationViaSampling: () =>
            t(
                'Adds the ability for a user to segment his list via a random sample for testing purposes. LIST_SEGMENTATION_VIA_ATTRIBUTES should also be activated.',
            ),
        dupSubCheck: () =>
            t(
                'THIS SHOULD BE ACTIVATED FOR EVERY CUSTOMER. This business rule prevents a subscriber from receiving two emails if his address is on more than one mailing list at the time of send.',
            ),
        dynamicContent: () =>
            t(
                'Allows a user to add dynamic content rules to Content Areas while editing an email built from a template.',
            ),
        selectTrackingUsers: () =>
            t(
                'In a standard Connect or Lock&Publish account the user with the ability to add/edit other users can also determine which jobs can be viewed by which user. A screen appears during the send process with a checkbox list of users to select.',
            ),
        listSegmentationViaAttributes: () =>
            t(
                'Adds the ability for a user to segment his list via a set of attribute based rules, i.e. state equal to IN',
            ),
        freeFormOrientation: () => t('A special orientation (no glue).'),
        surveys: () => t('Adds the Survey Library to the Reference Library tool set.'),
        emailTextLineLength: () =>
            t('Changes the default hard wrap to 65 characters instead of 80 on text emails.'),
        textEmailWrapControl: () =>
            t('Allows users to turn off the hard wrap and/or set their own wrap length.'),
        subListConfirm: () =>
            t(
                'When activated a button is added to the list page which walks a user through the steps of setting up a double opt-in email. Recipients must click a link before being added to the mailing list. This feature can only be used in conjunction with lists built from a web-site sign up form.',
            ),
        trackingForTextEmails: () =>
            t(
                'While it is technically impossible to track open rates for text emails, links can be tracked. However recipients can see the redirector code wrapped around the link and often prefer not to track the links in text emails.',
            ),
        availableProfileAttributes: () =>
            t(
                'Used in conjunction with the PROFILE_ACCESS rule, enter the number of attributes available to this account. These are sold in blocks of ten.',
            ),
        dynamicLookup: () =>
            t(
                'Automatically populates a content area based upon an attribute value (which holds the name of the content to display). Example -- If attribute State = IN Display (Colts) otherwise Display (NFL team). Can display text or different attributes values.',
            ),
        emailChangeOfAddress: () =>
            t(
                'Enabling this business rule allows for an email address change to be tracked and returned as part of the bulk export.',
            ),
        toolTipsMenu: () => t('Not used in ET04'),
        datagenceUser: () => t('A custom setting; Marketing Cloud says nothing more about it.'),
        toolTipsApp: () => t('Not used in ET04'),
        singleSubListConfirm: () =>
            t(
                'When activated a button is added to the list page which walks a user through the steps of setting up a confirmation email. This feature can only be used in conjunction with lists built from a web-site sign up form.',
            ),
        substitutionLookup: () =>
            t(
                'Allows clients to put a substitution string in an email that is replaced at a macro level (not at a subscriber level) based on a file that they upload to our site.',
            ),
        listSegmentationCopy: () =>
            t(
                'Rather than moving the resulting subscribers during the segmentation process this rule allows the users to create copy of the subscribers. This keeps the source list in tact. It is not recommended for testing.',
            ),
        largeListClient: () =>
            t(
                'To expedite opening the Subscribers page in the app you can activate this feature. It doesn’t call the database because subscriber counts will not be shown on the page. Click Details to see subscriber counts.',
            ),
        websiteCollectionTool: () =>
            t(
                'Code provided to customer that assists with the development of website email address form. Instructions, including code samples, are location in Sharepoint.',
            ),
        listSegmentationRefresh: () =>
            t(
                'An option on the list details page that reruns the segmentation rule and prevents the user from having to rewrite it.',
            ),
        listSegmentationOneStep: () =>
            t(
                'Normally the segmentation process contains an evaluation step which asks the user to confirm the counts and proceed with the move or copy. The onsetep process skips this step and immediately moves/copies the subscribers to a new table.',
            ),
        segmentationRuleOperatorToggle: () =>
            t(
                'Allows the user to toggle between AND and OR operators when combining multiple rules for segmentation or dynamic content.',
            ),
        redirectEmailSends: () =>
            t(
                'Allows the user to send functional dynamically built emails based on actual subscriber data from a list to a single email address.',
            ),
        conversionTracking: () =>
            t(
                'Tracks the visits and conversions on your website that come from your emails. Needs setup on the website.',
            ),
        replyMailManagement: () =>
            t(
                'An automated process to manage inbound emails such as auto-reply, manual unsubscribe requests and filter customer service questions. Instructions to send clients are available in salesforce. Please contact Deliverability to complete implementation after turning this on.',
            ),
        aPI: () =>
            t('The old XML API, out of service since October 2018. Should not be turned on.'),
        mTAIPAffinity: () => t('Private IP Address'),
        childrenBusinessRules: () =>
            t(
                'This business rule in conjunction with a set of XML rules added to the Edit Account page automatically adds the same feature set as the Admin account to newly created LP accounts.',
            ),
        encryptedImports: () => t('Enables GPG or GnuPG encryption for import files.'),
        multiFromConnect: () =>
            t(
                'When activated the list of usernames and email addresses is now in a dropdown list of possible From Names and Reply Addresses.',
            ),
        segmentationSend: () =>
            t(
                'A good alternative to the LIST_SEGMENTATION_COPY business rule, this allows the user to target a list during the send process. The process does not result in a new sublist and maintains the integrity of the root list. It also keeps subscriber history at the root level.',
            ),
        updateEmailChangeOfAddressOnImport: () =>
            t(
                'An extension of the previous business rule. If the first rule is on, and this one is enabled, the import process will verify if the email address is in the changed table and if so skip it. This slows imports considerably.',
            ),
        sFIntegration: () => t('Enables the automatic connection between salesforce.com and ET.'),
        lPJobSendLimit: () =>
            t(
                'Allows channel administrator to set a limit on the number of jobs a Lock & Publish member can send per week.',
            ),
        dynamicContentMultiAttributes: () =>
            t(
                'Designed for complicated dynamic content rule sets users can build rules from more than one attribute separating statements with ands/ors.',
            ),
        unsubLinkCheck: () =>
            t(
                'When enabled, this business rule checks for the unsubscribe link within an email (text and html). Value = 1 (which is the default) will log a warning message and still allow the email to send even though it failed validation. Value = 2 will validate the email and throw an exception if the email fails validation.',
            ),
        specialLinkParams: () =>
            t(
                'Automatically adds required parameters to all links in an email at the time of send for CoreMetrics web analytics package. Will be used for all analytics integrations.',
            ),
        folderDetailView: () =>
            t(
                'User has the ability to see the folder/detail view within the ET04 navigation. This will eventually move from a business rule to a user setting in the Admin portion of the app as an option.',
            ),
        sendSpeedGovernor: () =>
            t(
                'On the final send screen there is a checkbox to turn on and a dropdown to select the rate (50k/hour-500k/hour). You can also select the have sends occur between certain hours only. Note: The send throttle will not always send at this rate consistently. It is possible that this rate may not be reached. This throttle is a "not to exceeded the rate" governor.',
            ),
        iNTERNATIONALIZATION: () =>
            t('Provides French, German, Italian and Spanish unsubscribe and profile text pages.'),
        maxSubJobCount: () =>
            t(
                'Turbo send capabilities. ET Admin can determine 2x or 3x performance. Has impact to system, especially tracking, please check with Manager before activating.',
            ),
        unicodeSupport: () =>
            t(
                'This business rule is the foundation for the International Character support. This allows a customer to input any language into the HTML editor and send an email. This also powers the forward facing subscriber pages so that the appropriate text is displayed to the end use. Another piece of this is properly formatting the email header in the OMM.',
            ),
        extendedAttributes: () =>
            t(
                'Ability to store a number of attributes in a separate or hidden location. They do not show up in the UI, but are available as attributes.',
            ),
        externalSendIntegration: () =>
            t(
                'Link to external website for sends. Enter a complete URL starting with either http:// or https:// (in the "Quality" option of this BR) for the link to work.',
            ),
        wrapHttpGetUrls: () =>
            t(
                'Enables wrapping and tracking of links in HTTPGet content. Enter the maximum number of HTTPGet commands that are allowed in each email (normally 1). The maximum that is recommended for this setting is 100. Greater than than adversely affect email send performance.',
            ),
        subs04: () => t('Enable the member to use Subs04 architecture'),
        listSuppression: () =>
            t(
                'Allows clients to exclude subscribers from receiving an email based on the lists they are on or the groups they belong to.',
            ),
        groupAccess: () =>
            t(
                'This rule determines if the member has access to the groups section of the application.',
            ),
        reportingAccess: () =>
            t(
                'This rule determines if the member has access to the Reporting features of the application.',
            ),
        bCCEmail: () => t('Lets users add one BCC recipient to every email sent.'),
        bounceHost: () => t('Sets the server that other mail servers send bounces to.'),
        physicalAddressSuppression: () =>
            t('Allows clients to send emails without the physical address substitution strings.'),
        deliverabilityByDomainReport: () =>
            t('Gives access to the report of deliverability by domain.'),
        allSubscribersAccess: () => t('Gives limited access to the All Subscribers list.'),
        additionalEmailAttributes: () =>
            t('Enables additional attributes associated with an email'),
        extendedTaskScheduling: () => t('Enables extended task scheduling'),
        commentedEmailAddress: () => t('Allows comments in email addresses.'),
        oMM2: () => t('Determines if OMM2 (slot architecture) is used to process mail'),
        mAXIMUM_HEADER_FOOTER_COUNT: () =>
            t(
                'The total of headers & footers (summed) allowed for a member. if this rule is NOT present it will default to 10.',
            ),
        rEPRESENTATIVE_IMAGE_REPOSITORY: () =>
            t(
                'This changes the structure of image storage. Images will be placed in folders which match the names of their categories.',
            ),
        dOMAIN_KEY_SIGNING: () =>
            t(
                'Determines if email sent for member should be signed using domain keys for target domains that support this feature',
            ),
        requireSecureCookies: () =>
            t(
                'This feature allows clients to require the use of secure cookies when accessing the ExactTarget site.',
            ),
        enhancedFTP: () => t('Allows customer to have an account specific FTP directory'),
        pPOIntegration: () =>
            t('Allows content to be retrieved from external web site and inserted into an email.'),
        extendedSearch: () => t('The Extended Search Feature of Foyt.'),
        contentCreationV2: () => t('Turns on version 2 of the email and template editor.'),
        sLOT_SERVICE_IMPORT: () =>
            t('Use SSI for imports, Salesforce Imports. This does not affect ET03 clients.'),
        globalAttributes: () => t('Allows use of Global Attributes'),
        gOODMAIL_IMPRINTING: () =>
            t(
                'Determines if email sent for member should include Goodmail imprinting for target domains that support this feature',
            ),
        pERSONALIZATION_DEFAULT: () =>
            t(
                'Allows users to define an instance level default value for a personalization string.',
            ),
        dISPLAY_BLOCK_BOUNCE_CATEGORY: () =>
            t(
                'Shows block bounces as a category of their own in the job details of tracking. When off, they count as soft bounces.',
            ),
        rAZOR_ORIENTATION: () => t('Enables updated orientation management in the Razor editor.'),
        tRIGGERED_SENDS: () => t('Enables or disables triggered send emails'),
        iNTERACTIONS: () =>
            t('Allows accounts access to the Interactions functionality within the application.'),
        aDVANCED_LIBRARIES: () => t('Turns on Content Builder.'),
        lIBRARY_UPLOAD_METHOD: () =>
            t(
                'The data field for this BR determines where an uploaded image or document will be stored.',
            ),
        mSCRMIntegration: () =>
            t(
                'Enables MSCRM Integration for Version 4 Only. This should NOT be enabled for MSCRM 2011',
            ),
        mAX_EMBEDDED_URL_LENGTH_HTML: () =>
            t(
                'Determines the maximum length of target urls embedded in wrapped links in HTML email for always on clicks. Rule is applied when on. Quality of 0 or greater determines max length. Quality of null or less than 0 means target urls are embedded without regard for length.',
            ),
        mAX_EMBEDDED_URL_LENGTH_TEXT: () =>
            t(
                'Determines the maximum length of target urls embedded in wrapped links in text email for always on clicks. Rule is applied when on. Quality of 0 or greater determines max length. Quality of null or less than 0 means target urls are embedded without regard for length.',
            ),
        wRAP_FORMS: () => t('Determines if HTML form tag urls are wrapped for tracking redirect'),
        dATA_EXTRACT: () =>
            t(
                'Enables the ad hoc data extract feature (The WebServices and FTP_Import rules also need to be activated for feature to work.)',
            ),
        gLOBAL_UNSUBSCRIBE: () =>
            t(
                'Adds a categorization mechanism to the global unsubscribe list to facilitate greater feedback on attempts to import individual subscribers on the global unsubscribe list.',
            ),
        eMC: () => t('Governs access to the custom EMC Send Email Page'),
        uI_SETTINGS: () => t('Governs access to the UI Settings preference center'),
        iNTERACTIONS_SENDS: () => t('Enables or disables Interactions Sends'),
        dynamicEmailBasePage: () =>
            t('Enables the use of advanced content management capabilities'),
        cAMPAIGNS: () => t('Gives access to programs. Other business rules are needed as well.'),
        cUSTOM_OBJECTS: () => t('Gives access to data extensions.'),
        sECURE_LINK_WRAPPING: () =>
            t(
                'Secure Link Wrapping BR need to be enabled with Quality of 1, Disabling or modifying the BR require approval from SFMC Trust Team. Email - securityopsrequest@exacttarget.com',
            ),
        hTTPGet_UI: () => t('Adds a UI for inserting HTTP Gets in the editor'),
        mESSAGE_FUNCTIONS: () => t('Enables or disables Message Functions'),
        vOICE_SEND: () => t('Turn on to support Voice messages'),
        sMS_SEND: () => t('Turn on to support SMS messages'),
        eMBEDDED_AD_SUPPORT: () => t('Turn on to wrap support ads embedded in emails'),
        tIME_ZONE_AWARENESS: () => t('Governs time zone awareness functionality'),
        pRIMARY_NAVIGATION_SETTING: () => t('Governs access to the primary navigation setting'),
        mICROSITES: () => t('Enables MicroSite feature'),
        sUBSCRIBER_KEY: () =>
            t('Enables the client to add subscribers with a key other than e-mail address.'),
        sUBSCRIBER_LIST_LEVEL_ATTRIBUTES: () =>
            t(
                'Allows the Marketer to define attributes for a subscriber in which the values for the attributes differ from list to list',
            ),
        oBJECT_EXTENSION: () => t('Enables access to the object extensions feature'),
        fILE_TRANSFER_LOCATIONS: () =>
            t('Allows clients to manage their source and destination file locations'),
        aCTIVITIES: () => t('Governs access to Activities within Interactions.'),
        sEND_TIME_FILTERING: () =>
            t(
                'Controls visibility of the Exclude Subscribers Based On section of the User-Initated Send page.',
            ),
        aSYNC_API: () =>
            t(
                'No longer needed for the asynchronous API. Used to handle triggered send calls asynchronously.',
            ),
        wINDOWS_LIVE: () => t('Enables WINDOWS_LIVE security for Microsite pages'),
        eNHANCED_TESTING: () =>
            t('A security feature to allow customers to work with test objects'),
        iMPORT_SEQUENCING: () => t('Enables files to be imported in sequential order.'),
        cUSTOM_HOME_PAGE: () =>
            t(
                'Enables clients to specify a custom home page. Specify the url in the quality field',
            ),
        pERSONALIZED_URLS: () => t('Enables PERSONALIZED_URLS for Microsite pages'),
        pORTFOLIO_ACCESS: () => t('Grants access to the Portfolio Library.'),
        dATA_EXTRACT_ACTIVITY: () =>
            t('Enables data extracts to be defined as activities in an interaction'),
        eNHANCED_SENDER_PROFILE: () =>
            t(
                'Enables enhanced sender profiles. This allows AMPScript expressions in the From Name and From Email fields.',
            ),
        qUERY_ACTIVITY: () =>
            t(
                'Governs access to the Query Activity within Interactions. The default time out is 30 minutes. It can be increased to a maximum of 2 hours by putting the total number of minutes in the Business Rule Quality. You must have both DBA and Product Management approval before you change the time out.',
            ),
        pRODUCT_ALERTING: () => t('Governs access to Product Alerting functionality.'),
        lIVE_CONTENT: () =>
            t('Governs access to Live Content functionality such as Google Ads and Coupons.'),
        tRANSFER_ENCODE_EMAIL_BODY: () =>
            t(
                'Enables quoted-printable or base64 encoding of email bodies at send time to avoid the need to split long lines.',
            ),
        eNTITY_TAGGING: () => t('Enables clients to tag the entities.'),
        tRACKING2: () => t('Enables access to new tracking portal'),
        sYSTEM_DATA_VIEWS: () =>
            t('Governs access to the system data views from the Query Activity.'),
        tEMPLATE_UPDATING: () =>
            t('Dynamically alter emails when the underlying templates change.'),
        rEPORT_ACTIVITY: () => t('Enables reports to be defined as activities in an interaction'),
        fILTERING: () => t('Enables the Filtering 2.0 feature'),
        dATA_PRIVACY: () =>
            t(
                'Hides all stored data that identifies a subscriber, such as email address and name; only the subscriber key stays.',
            ),
        mESSAGE_PRIORITY: () =>
            t(
                'Allows Users to configure triggered sends with a priority of high, medium, or low. The default will be medium.',
            ),
        triggeredSend_To_DataExtension: () =>
            t('Allows a TriggeredSend to use a DataExtension as a source.'),
        sENDER_HEADER: () => t('Allows Users to configure Sender Headers in the SendProfile.'),
        sEND_LOGGING: () => t('This business rule will enable send logging.'),
        dATA_EXTENSION_RETENTION_POLICIES: () =>
            t(
                'Specifies if a user is allowed to set the retention policy for their data extensions.',
            ),
        aSYNC_TRIGGERED_SEND_PRE_VALIDATION: () =>
            t('Enables validation of async triggered send calls.'),
        eMAIL_DATA_SOURCE: () =>
            t('Controls the source of the email address for Data Extension sends.'),
        lOG_DATA_EXTENSION_IMPORT_ERRORS: () =>
            t('Enables the logging of data extension import validation error to a table'),
        lINK_TRACKING_DISABLED: () => t('Disables link tracking for an account.'),
        pIVOTAL_VERACITY_INTEGRATION: () =>
            t('This is a temporary business rule for turning on the Pivotal VERACITY integration.'),
        sF_DXN: () => t('Enables data extensions support for Salesforce enabled Accounts'),
        sMS_MO_ADV: () => t('Turn on to enable advanced SMS MO configuration screens.'),
        sMS_MO_WIZ: () => t('Turn on to enable SMS MO configuratioin wizards.'),
        aLWAYS_ON_TRIGGERED_SENDS: () => t('Turns on always-on triggered sends.'),
        sMS_MO_SHARED: () => t('Turn on to enable SMS MO shared short code keyword functionality.'),
        mEASURE: () => t('Enable the ability to create or modify Measures'),
        iMPRESSION_REGION_TRACKING: () =>
            t('Enables tracking by impression regions in message content'),
        p3P_HEADER_SERVING: () =>
            t(
                'Enables P3P Policy Header serving on open (sometimes required for setting cookies for conversions and running JavaScript when the app is embedded)',
            ),
        dYNAMIC_TEXT_CONTENT: () => t('Enables dynamic content in a text email.'),
        dYNAMIC_ATTRIBUTE: () => t('Enable the ability to create or modify Dynamic Attributes'),
        aRCHIVE_EMAIL: () => t('Turns on the archiving of sent emails.'),
        tRIGGERED_SEND_SUBSCRIBER_ERROR_THRESHOLD: () =>
            t(
                'Sets the number of consecutive subscriber errors that must occur before a triggered send job is set to an error state.',
            ),
        aGENCY_CREATE_ALLOW_EDITIONS: () =>
            t('Lets an agency create accounts and choose their edition.'),
        eMAIL_ATTACHMENTS: () => t('Allows files to be attached to emails.'),
        pUBLICATION_LISTS: () => t('Enables support for Enterprise 2.0 Publication Lists'),
        sPAM_ASSASSIN: () => t('Enables the Spam Assassin content validation API functionality'),
        eNHANCED_FTP_UPLOAD: () =>
            t(
                'Allows the Subscriber Import Wizard to use the Enhanced FTP folder for file uploads.',
            ),
        sKIP_LIST_CERT: () =>
            t('Allows the Subscriber Import Wizard to skip the Opt-In certification step.'),
        cUSTOM_NAVIGATION: () =>
            t('Enables clients to extend the tabbed navigation in the application'),
        sUBSCRIBER_LEVEL_PRIVATE_DOMAIN: () =>
            t(
                'Enables the ability to specify private domains for email links and headers and email character set encoding at the subscriber level. The quality specifies the name of the attribute or data extension field that contains the key identifying the private domain set for subscribers.',
            ),
        rOLE_BASED_ACCESS_CONTROL: () =>
            t('Exposes the new permission model allowing more granular control over permissions'),
        aUDIENCE: () => t('Turns on Enterprise 2.0 audiences.'),
        dATA_RETENTION: () =>
            t(
                'Shows the Data Retention Node in the Left Nav > Admin > Data Management. Use the quality field to override the default storage limit of 18 months. This value is always in months. For example, if you want to store data for 3 years, enter 36.',
            ),
        pROGRAMS_30: () => t('Enables support for Programs 3.0 actions'),
        sOCIAL_NETWORKING: () => t('Enables the Social Forwarding functionality'),
        gRID_FILTER_GROUP: () =>
            t('Enables filtering and grouping on grid listing pages in the UI'),
        lIST_CLASSIFY: () =>
            t('Associate a list type with a send classification to determine import behaviors.'),
        allow_Blank_File_Processing: () =>
            t(
                'Lets an empty file be imported without an error. Quality “stop” ends the import right away; “continue” goes on, which empties the data extension of an overwrite import.',
            ),
        eDITOR_ALT_HTML_GEN: () =>
            t(
                "Switches the way the editor builds the content area HTML in the WYSIWYG orientations from the browser's default engine to the custom version always used in Smart Capture orientations.",
            ),
        vOICE_SEND_TRANSFER: () => t('Enables transfers from voice sends'),
        cUSTOM_RETURN_PATH_HEADER: () =>
            t(
                'Allows the use of an alternate Return-Path header for domains that display the Return-Path header instead of the From header.',
            ),
        oVERRIDE_ENCODING: () => t('Allows the Account to specify which file encoding to use.'),
        pROFILE_LINK_CHECK: () =>
            t(
                'When disabled, this business rule checks for the profile link within an email (text and html).',
            ),
        cONVERT_DATETIME_IN_API: () =>
            t(
                'Controls whether DateTimes are converted to local time in the API. The default is ON.',
            ),
        dEFAULT_NULL_REPRESENTATION_ON_IMPORTS: () =>
            t(
                'This allows the account to use a keyword in their import files instead of an empty value to represent a null value. The empty values in the import file will then be imported as an empty string for text fields. Populate the quality field to specify the null representation to use.',
            ),
        fUNCTION_DATASOURCE: () => t('Enables functions from additional datasources'),
        sAVE_EMAIL_AS_TEMPLATE: () =>
            t(
                'Save Emails as Templates Allows emails to be saved as templates, as well as other functionality.',
            ),
        jOB_LOGGING: () => t('Enables Job Logging.'),
        dEFAULT_EOL_REPRESENTATION_ON_IMPORTS: () =>
            t(
                'This allows the account to use a keyword in their import files instead of the standard CR and/ or LF characters to represent the end of line. This allows the client to use new line characters within a field without having to surround the field in double-quotes. Populate the quality field to specify the EOL representation.',
            ),
        sTATIC_CONTENT_EMAIL: () =>
            t(
                "Enables the ability to create static content emails - Emails that are untouched by the OMM engine when sent. No validation, substitutions, or other manipulations are done to the email's content",
            ),
        tEXT_ONLY_EMAIL: () => t('Enables the ability to create emails that are only plain text.'),
        aTTRIBUTESET: () => t('Enables support for Enterprise 2.0 AttributeSets'),
        eMAIL_APPROVAL: () => t('Enables support for Enterprise 2.0 Email Approval'),
        eNHANCED_AUTHENTICATION: () =>
            t(
                'Governs access to enhanced authetication security policies. If enabled, the user security policy is defined by the authentication permissions. Otherwise, legacy userID/password access is used.',
            ),
        friendlyReplyTo: () =>
            t(
                "Causes outbound mail's Return-Path header to be encoded with a friendly email address as opposed to the mechanized pattern used by RMM.",
            ),
        sF_DEDUPE: () =>
            t('Enables Salesforce pages to display optional OMM deplication option at send time'),
        oRACLE_INTEGRATION: () => t('Enables Integration with Oracle CRM'),
        tEMPLATE_UI: () =>
            t('Template UI Refresh Enables the .net version of the Email Template UI.'),
        dATA_EXTENSION_IMPORT_REMOVE_DUPLICATES: () =>
            t(
                'When turned on, all duplicates in a DE import file will be removed. If this is ON and quality = "UI", then all duplicates in a file will be removed by default but the customer can override this behavior through the UI import definition screen.',
            ),
        lOCALIZATION: () =>
            t(
                'Provides individual Business Units with the ability to modify their localization settings.',
            ),
        tWITTER_AMP_SCRIPT: () => t('Enables Twitter Amp Script Functions.'),
        lIVE_CONTENT_TRANSACTION_KEY_OVERRIDE: () =>
            t(
                'Allows the user to override the name of the _TransactionKey attribute used by Live Content.',
            ),
        lIST_OPTIMIZATION: () =>
            t(
                'Enables faster loading of the my lists section by optimizing the retrieval of the subscriber counts',
            ),
        pROGRAM_MINUTE_SUPPORT: () =>
            t(
                'Enables Programs to support reoccurring schedules with a frequency of minutes; Quality is the minimum allowed frequency (5 would allow programs to only be scheduled for every 5 minutes.) DO NOT ENABLE WITHOUT APPROVAL FROM DEV!',
            ),
        cREATE_FILER_FOLDERS: () => t('Creates the file folders when a new account is set up.'),
        sMIME_SIGNING: () => t('Enables SMIME signature support.'),
        dESIGNATE_TRACKING_FOLDER: () =>
            t('Lets users choose a folder for the tracking results of their sends.'),
        ent1FolderSupport: () =>
            t(
                'Allows enterprise 1 account users to publish emails to subfolders of the global email folder.',
            ),
        sUBSTITUTION_FORMAT_BY_NAME: () =>
            t('Enables custom attribute formatting based off the attribute name.'),
        rEPLY_ADDRESS_TRANSLATION: () => t('Supports anonymous address translation.'),
        eNTERPRISE_CREATE_ALLOW_EDITIONS: () =>
            t(
                'Allows Enterprise accounts the ability to create child accounts and select an Edition',
            ),
        aPP_LANDING_PAGES: () => t('Lets users create landing pages of the type Application Page.'),
        pERSON_MODEL: () =>
            t(
                'Enables support for management of People, Addresses, Attributes, Relationships, and Lists using the Person Model',
            ),
        jOB_LEVEL_PRIVATE_DOMAIN: () =>
            t(
                'Allows the private domain set to be configured at the job level via the Delivery Profile.',
            ),
        pRESERVE_REPLY_ATTACHMENTS: () =>
            t('The attachments to inbound mail are preserved and forwarded if applicable.'),
        nEW_SUBSCRIBER_LISTING_PAGES: () =>
            t(
                'Uses the new listing pages and controls for the Subscribers section including my subscribers, my lists, my groups, and publication lists',
            ),
        aPI_ACCESS_VALIDATION: () =>
            t('Checks the permissions of API users for each object and operation.'),
        fILTER_INBOUND_SPAM: () =>
            t(
                'Applies to inbound Reply and Unsolicited email articles for accounts configured for RMM v1/v2 May require addtional provisioning, contact IMTA for details.',
            ),
        eNTERPRISE_ATTRIBUTE_OPTIMIZATIONS: () =>
            t(
                'This is a business rule for those Enterprise 2.0 accounts with a lot of subscribers. It will enable the new attribute addition optimizations that speed up creation of new attributes with default values. NOTE: This should be turned on with version 6 of imports or the account imports might break!',
            ),
        iNLINE_GROUP_PROPERTIES: () =>
            t('Displays the group properties in an inline mode rather than the popup dialog.'),
        iMPORT_API_CREATE_SUBSCRIBER: () =>
            t('Route API Create Subscriber calls through the bulk Import system.'),
        sLOTSERVICE_HONOR_DAYLIGHT_SAVING: () =>
            t(
                'This is a business rule is in the automatic observance of the Daylight switch for customers with recurring programs. When turned on, this will automatically determine when scheduling the next occurrence if the daylight saving time should be adjusted.',
            ),
        sERVER_SIDE_JS_ACTIVITY: () => t('Enables Server Side Javascript Activity.'),
        pERSONALIZATION_MENU_CUSTOM_OBJECT: () =>
            t('Allows Data Extensions to be selected for an email in the editor.'),
        bURST_SEND: () =>
            t(
                'Allows burst sending: sends with the highest priority, which get more sending capacity.',
            ),
        aUDIENCE_BUILDER: () => t('Turns on Audience Builder and its activities.'),
        pULSE_EVENTS: () => t('Determines if an account has pulse events enabled.'),
        sF_USE_SEND_CLASSIFICATIONS: () =>
            t('Enables Send Classification fields for From on Salesforce Email Send page.'),
        aBTesting: () => t('Shows the A/B test button.'),
        iNBOX_PREVIEW: () => t('Enables Inbox Preview.'),
        mANUAL_SEED: () => t('Enables manual seed list.'),
        iP_WHITELIST: () => t('Enables the client to manage their IP Whitelist in the GUI'),
        sSJS_STRICT_NULL: () =>
            t(
                'When enabled, SSJS script will error when properties on null or undefined variables are accessed.',
            ),
        dATA_FACTORY_UTILITY: () => t('Enables DATA_FACTORY_UTILITY in the UI'),
        sYNCH_DEFAULT_SENDERPROFILE_ACCOUNTPROFILE: () =>
            t(
                'Synchronizes Default SenderProfile FromName and FromEmail with account profile FromName and Email',
            ),
        dELAYED_DELIVERY: () => t('Enables delayed delivery sends.'),
        sAML_SSO: () =>
            t(
                'Enables ExactTarget to be configured for integration with a 3rd party identity provider via the SAML protocol.',
            ),
        uRL_SHORTENER: () =>
            t('Determines if the member has been granted permission to the URL Shortener service.'),
        dATA_EXPORT_CONTROLS: () =>
            t(
                'Turns on security features for data exports, such as a list of allowed email addresses.',
            ),
        sTATS_STREAMING: () => t('Determines if an account should stream stats data.'),
        multi_Language_Support: () => t('To support different languages'),
        iD_VALIDATION: () =>
            t(
                'Enables the client to provide a second factor of authentication when off-whitelist.',
            ),
        cONTEXTUAL_SUPPRESSION_LISTS: () => t('Gives access to auto-suppression lists.'),
        vALIDATE_SOAP_RESPONSES: () =>
            t('Enables rewriting of soap responses to conform to strict validation.'),
        dISPLAY_ADDRESS_BAR_ON_POPUPS: () =>
            t('Asks the browser to show the address bar on pop-up windows. Off by default.'),
        hTTPGET_DEFAULT_CHARSET: () =>
            t(
                'Specifies a default character set to use when there is no character set in the response headers.',
            ),
        sECURE_EMAIL_ADDRESS: () =>
            t(
                'Indicates that the email addresses stored in the ExactTarget system are actually secure tokens that need to be resolved at send time by calling a remote service.',
            ),
        contacts: () => t('Turns on contacts.'),
        hubReporting: () => t('Enables Hub Reporting'),
        pAUSE_RESUME_SEND: () => t('Allow sends to be paused and resumed by the user'),
        eNFORCE_EMAIL_ACCESS_PERMISSION: () =>
            t(
                'Dictates whether or not the ET Email app enforces the Email->General->Access permission at login time.',
            ),
        uSE_TIME_SERIES_HOURLY_STATS_ADAPTER: () =>
            t(
                'Retrieve Social Pages aggregate data from time series aggregator service instead of SQL Server.',
            ),
        cUSTOM_SUBSTITUTION_STRINGS_VALIDATION: () =>
            t(
                'Enables the client to define their own substitution string that is validated at the time of send and at the time.',
            ),
        aPPROVALS: () => t('Gives access to approvals.'),
        sOCIAL_PAGES_PACKAGING: () => t('Social Pages Core Packaging.'),
        iNTERACTION_STUDIO: () => t('Enables INTERACTION STUDIO functionality'),
        cUSTOM_GEAR: () => t('Lets users create custom gear.'),
        sEND_MULTIPLE_DATA_EXTENSIONS: () => t('Send to Multiple Data Extensions'),
        lIMIT_MAX_PW_LOCKOUT_OPTION: () => t('Limit the MaxINvalidLogin Options'),
        gROUP_EXPRESSION: () =>
            t(
                'Allows use of mixed SQL operators in Data Filters. Should be enabled for all accounts. The GENewUI quality is no longer necessary.',
            ),
        aLLOW_MOBILE_LAYOUTS: () => t('Shows mobile layouts in the user interface.'),
        fILE_TRIGGER: () => t('Enables File Trigger functionality in AutomationStudio'),
        mOBILE_AUTOMATIONS: () => t('Enables access to Mobile products within AutomationStudio'),
        aNTIVIRUS_SCAN_UPLOADS: () =>
            t('Scans uploaded files for viruses before they are accepted.'),
        cOM_IGO_CK_PRODUCTS: () =>
            t(
                'Managing client IGoDigital features. Valid values can be [web_recommendations, email_recommendations, guided_selling, basket_builder] separated by commas.',
            ),
        iMH_ONLY: () =>
            t('Indicates whether a members.exacttarget.com account will be redirected to the IMH'),
        hX_INSTALL: () => t('Controls ability to install Hub Exchange.'),
        aUTO_ASSIGN_BUSINESS_UNIT: () =>
            t('Assigns subscribers to business units when they are added to the enterprise.'),
        rMM_STORE_CONVERSATIONS: () =>
            t(
                'Allows conversations passing through RMM to be stored in a Data Extension created from a CustomObjectTemplate.',
            ),
        mESSAGE_VOLUME_LIMIT: () =>
            t('The daily sending limit for email and sms messages for an account.'),
        eNABLE_CAMPAIGNS_CHATTER: () => t('Enable SalesForce Chatter integration for campaigns.'),
        rMM_NDR_TOSENDER: () =>
            t('Sends a non-delivery report to a sender if the TO address cannot be validated.'),
        aLT_CAMPAIGN_START: () => t('Shows programs in a different order at their start.'),
        dOMAIN_BASED_DELIVERY: () => t('OMM based domain level delivery control'),
        eNABLE_SEND_LOG: () => t('Enables Send Log for the user.'),
        rMM_GROUPBY_WORDCOLLECTION: () =>
            t('Supports grouping RMM match actions on entire word collections.'),
        hIVE_QUERY_ACTIVITY: () => t('Enables HIVE_QUERY_ACTIVITY in the UI'),
        bLACKOUT_DATES: () => t('Turns on blackout dates, on which nothing is sent.'),
        jAPAN_COMPACT_HTML: () =>
            t('Enables the cHTML and Feature Phone/Deco Mail validations for the Japan market'),
        mSCRM_Integration_2K: () =>
            t(
                'Enables MSCRM Integration for 2011 and 2013. This rule should NOT be enabled for MSCRM V4',
            ),
        aNONYMOUS_EMAIL_OPT_IN: () => t('Lets people subscribe by sending a blank email.'),
        dECO_MAIL_SUPPORT: () =>
            t('Enables device preference attribute and custom object fields options.'),
        cONTENT_REPOSITORY: () => t('Gives access to the content repository.'),
        dISABLE_ENCRYPTED_PASSWORD: () =>
            t(
                'Disable writing of encrypted password values and mark as ready to have encrypted password values permanently erased',
            ),
        xRL: () => t('Cross-Channel Resource Locators (XRLs)'),
        eDITOR_OPT_IN: () => t('Displays opt-in banner for new editor and CMS in Email.'),
        eNCRYPTED_DATA_SENDING: () =>
            t('Enables sending to encrypted email addresses and phone numbers'),
        eNABLE_CAMPAIGNS_CONTENT_APPROVAL: () =>
            t('Enable Content Approval tab in Campaigns application.'),
        sENDABLE_DE_MAPPING_RESTRICTION: () =>
            t(
                'Limit the mapping options on a Sendable Data Extension by not allowing Subscriber ID.',
            ),
        dATA_CONNECTOR: () =>
            t('Syncs data with an outside system, named in quality; only Salesforce so far.'),
        eNABLE_DYNAMIC_REPLYTO: () => t('Enable Dynamic ReplyTo functionality'),
        dMARC_FWD_REPLY_REWRITE: () =>
            t(
                'Enables header update for From and From Name headers, on and value (1) turns feature on, on and value (2) forces feature off',
            ),
        mOBILE_CONTACTS_OPTIN: () =>
            t(
                'The Contacts Opt In API will allow to opt in the MID or Enterprise to the new contacts screens.',
            ),
        cONTENT_PREMIUM: () => t('Turns on the premium features of the content editor.'),
        bUSINESS_UNIT_LIMIT: () =>
            t(
                'How many business units the enterprise account may have, held in quality: 0 means the parent account alone. Off, or on with an empty quality, means no limit.',
            ),
        jB_SFIntegration: () => t('Enables JourneyBuilder Activities'),
        dISABLE_CUSTOM_ROLE_CREATION: () =>
            t(
                'Stops users from creating custom roles and from changing the permissions of standard roles.',
            ),
        dISABLE_SHARED_OBJECTS: () =>
            t(
                'Disables the use of sharing objects across business units. This includes emails, data extensions, lists, templates, etc., both in the application and through the use of the API.',
            ),
        iMAGE_EDITOR_OPT_IN: () =>
            t(
                'When On, customer has given consent to send their images to a third party for editing. When Off, the image editor will be hidden.',
            ),
        dISABLE_APPROVALS_FEATURES: () =>
            t(
                'Disables access to approvals related features (Campaign Email Approvals, Content Approvals in Campaigns, cross-channel Approvals Services, Team & Workflow Management, Request/Asset Approval).',
            ),
        jOB_ATTRIBUTES: () => t('Enables additional Job-level attributes.'),
        sEND_MANAGEMENT: () => t('Access to advanced send management options.'),
        sALESFORCE_CONNECTEDAPP: () =>
            t('Enables the account to start using Connected App in Salesforce'),
        sEND_FLOW_V2: () =>
            t(
                'Enables the new Email Send Flow for customers to use during the Beta and Roll out period',
            ),
        wEBHOOKS: () => t('Enables WEBHOOKS. Requires STATS_STREAMING and SECURE_LINK_WRAPPING'),
        pREDICTIVE_AB_TESTING: () =>
            t('This business rule enables the Predictive A/B Testing feature for customers.'),
        sMTP_REST_SENDS: () => t('Enables or disables SMTP/REST Sends'),
        sMS_DISABLE_IMMEDIATE_UNSUBSCRIBE: () =>
            t('Disables the Immedidate Unsubscribe feature for SMS'),
        sMS_DISABLE_DISCONNECTFILE_UNSUBSCRIBE: () =>
            t('Disables the DisconnectFile Unsubscribe feature for SMS'),
        tILE_BASED_DASHBOARD: () =>
            t(
                'When value=1 then marketing cloud home page for the user will be loaded with the new Tile based dashboard.',
            ),
        aPPROVALS_SSO_NOTIFICATIONS: () =>
            t(
                'Puts a single sign-on link into approval notification emails instead of the Marketing Cloud link.',
            ),
        dISABLE_GLOBAL_SHARING: () => t('Stops users from sharing items with all business units.'),
        gLOBAL_NAVIGATION: () =>
            t(
                'Indicates whether the account uses Single Identity/Global Navigation. With this enabled UI logins will ONLY be possible by logging in via a Saleforce Org. And most user adminstration functionality will NO LONGER BE AVAILABLE through the MC admin UI. If you do not know what this is, DO NOT ENABLE IT. If enabling this for an existing account manually, some additional setup will be required.',
            ),
        aNALYTICS_ENGINE_EXPERIENCE: () =>
            t('Shows the newer tiles on the home page of Marketing Cloud.'),
        dYNAMIC_CONTENT_VARIATIONS_PREVIEW: () =>
            t(
                "Allows a user to see a report displaying the number of dynamic content block variations within an email message. The feature uses OMM's scrubbing and rendering processes, but the messages are discarded before being injected to our MTA",
            ),
        bYPASS_JB_TS_LOCKDOWN: () =>
            t('Bypass legacy Triggered Send page lockdown for Journey Builder Triggered Sends'),
        sALESFORCE_COMMUNITYSUPPORT: () =>
            t('Enables the account to start using Communities in Salesforce'),
        cONTENT_BUILDER_SHARING: () => t('Enables content and folder sharing in Content Builder'),
        sOAP_Authorization: () =>
            t(
                'WARNING HIGH RISK, DO NOT CHANGE Consult soapsta@salesforce.com before turning ON. Supported values for Data: 0 Enforce only, 1 log everything, 2 log failure, 3 Log Failure and Enforce',
            ),
        uNIQUE_MEMBER_SUBDOMAIN: () =>
            t(
                'Unique customer identifier for use with nonprivate domains. For new customers only.',
            ),
        salesforce_DMP: () =>
            t('Enables the account to start using Salesforce Data Management Platform'),
        vERIFY_SEND_DOMAIN: () =>
            t(
                'With VERIFY_SEND_DOMAIN ON in Admin Account Settings, User Properties and Sender Profile all sending domains associated with the MID must be verified prior to sending.',
            ),
        gOOGLE_ANALYTICS_INTEGRATION: () =>
            t('Enable Google Analytics Integration to provide wholistic tracking for marketers'),
        sECURITY_CONTEXT_OAUTH: () =>
            t('Enables the "Security Context" option on the Key Management screen'),
        sOAP_AUTH_ENFORCEMENT: () =>
            t(
                'LogSoapUsernameAudit = logs impersonation for username authentication, LogSoapOAuth LogSoapOAuth = logs impersonation for oAuth, EnforceSoapOauth = enforce no impersonation for oAuth',
            ),
        vERIFY_AKAMAI_REQUEST: () =>
            t(
                'Enables verification of requested Akamai resource. Used in conjustion with Portfolio. Logically ensures customer segregation on Akamai when enabled.',
            ),
        qUERY_DE_SHARING_VALIDATION_DEFERMENT_ENDDATE: () =>
            t(
                'If enabled and a date is specified in the Quality (in the form of MM/DD/YYYY), allows the date to be extended where, when a query activity runs, the custom objects accessed via ENT. syntax are actually shared with the account the query is running in.',
            ),
        mC_HOMEPAGE_LIGHTNING_ENABLED: () =>
            t('Gives the option to disable the new Lightning MC Homepage.'),
        cREATE_INTERNAL_PACKAGES: () =>
            t(
                'For Salesforce only: lets the account create packages with access to internal resources.',
            ),
        aUDIT_LOGGING_PREMIUM: () => t('Enables premium Audit Logging capabilities'),
        dISABLE_DOMAIN_WHITELIST: () =>
            t(
                'When this business rule is on, the domain whitelist check is disabled and not used for page or form submission redirects',
            ),
        aPI_AUTHENTICATION: () =>
            t(
                'WARNING HIGH RISK - Consult soapsta@salesforce.com before updating Data or Quality value. Supported values for Data: 1 enables BR, all other values disable BR Supported values for Quality: SoapUsernameDisabled = Soap API Requests authenticated with username/password are prevented',
            ),
        mOBILE_PUSH_SECURE_REGISTRATION: () =>
            t(
                'Enable Secure Registration Validation for Mobile Push Application Device Registrations',
            ),
        pUBLISH_PACKAGES: () =>
            t(
                'Enables users of Installed Packages to publish their packages. This allows the package to be installed into other accounts.',
            ),
        cREATE_LEGACY_PACKAGES: () =>
            t(
                'When on, users of Installed Packages will be able to create new packages using the legacy v1 framework. v1 packages using a Marketing Cloud App component will have the Claims JWT posted to their login endpoint.',
            ),
        mOBILE_PUSH_IN_APP: () => t('Enable In App Messages for Mobile Push'),
        bATCH_PERSONALIZATION: () =>
            t('Lets users create and use batch personalization activities.'),
        lINE_RETRIEVE_PROFILE: () =>
            t(
                "This rule allows customer to store their LINE's profile/Personal Identifiable Information (PII) anonymously. BR OFF: Profile data saved Anonymously, BR ON: Profile Exposed/Normal. Values do not impact the change.",
            ),
        lINE_JB_SENDACTIVITY: () => t('Enable LINE Messages for Journey Builder Send Activity'),
        mOBILE_PUSH_LEGACY: () => t('Enable Mobile Push legacy functionality in JB and UI'),
        mC_SETUP_APP: () => t('Activate the new MC Setup App. D'),
        dATORAMA_INTEGRATION: () => t('Turns on the data activity for the Datorama integration.'),
        mULTI_BOUNCE_DOMAIN_SUPPORT: () => t('Supports multiple bounce domains for a email send'),
        kEY_STORE_PROVIDER: () =>
            t(
                'This business rule configures which encryption key store a customer is configured to use for encryption key storage (e.g. AES keys for FLE or RSA keys for TDE). Chosen value is in the Quality field. Contact mc-platformdataprivacy@salesforce.com for any questions.',
            ),
        sFTPMaxUsers: () => t('Configure Maximum FTP users allowed per account'),
        c2C_ENABLED: () =>
            t(
                '[BETA] When ON, enables provisioning of tenant level data and keys that are needed to support Cloud To Cloud authentication use cases. This is enabled on the parent level.',
            ),
        iC_EMAILFORM: () => t('When enabled, users will have ability to use Interactive Content'),
        tAGS_NAME_MODE: () =>
            t(
                'When enabled, assets that contains tags will store the tag Names instead of tag IDs',
            ),
        aMPSCRIPT_ENT_LEVEL_DE_SHARING: () =>
            t(
                'Checks the sharing of data extensions at the enterprise level in AMPscript functions.',
            ),
        einsteinDataPooling: () =>
            t(
                'Opt out of data pooling to prevent user data from being co-mingled with other accounts to train models used in Einstein features.',
            ),
        mOBILE_PUSH_INAPP_BEHAVIORAL_TRIGGER: () =>
            t('Enable Behavioral trigger for InApp messages'),
        gOOGLE_AMP_FOR_EMAIL: () =>
            t(
                'DO NOT ENABLE WITHOUT APPROVAL FROM CONTENT BUILDER PRODUCT TEAM. This business rule is used to enable the Google AMP mime type for Content Builder emails.',
            ),
        hONOR_JB_DEFAULT_MOBILENUMBER_SETTING: () =>
            t('Honors Jb Setting and Sends MobileNumber to OMM along with SubscriberId'),
        cHAT_MESSAGING_PILOT: () =>
            t(
                'Enables the use of OTT pilot features, including Journey Builders WhatsApp messaging activity and Inbound Chat Entry Source.',
            ),
        cHAT_MESSAGING: () => t('Turns on chat messaging in Marketing Cloud.'),
        aLLOW_ET_KEY: () => t('Allows the old Marketing Cloud key in file transfer activities.'),
        mOBILE_PUSH_ENGAGEMENT_WAIT: () =>
            t('Enables the use of PUSH Engagement Wait Until features across MC'),
        mOBILE_PUSH_INAPP_EVENT_MANAGEMENT: () =>
            t('Enable event management feature for InApp messages'),
        eNABLE_AUTOMATION_TRIGGER_SOURCE: () =>
            t('Enable Automation trigger source for beta customers.'),
        aSYNCAPI_PERMISSION_CHECK: () =>
            t(
                'WARNING HIGH RISK, DO NOT CHANGE Consult soapsta@salesforce.com before changing. Supported values for Data: 0-Feature Disabled, 1-log everything, 2-log failure, 3-Log Failure and Enforce, 4-Enforce only',
            ),
        wEBCOLLECT: () =>
            t(
                'Enables webcollect forms access for customers, this is created to deprecate legacy landing pages/microsites and turn off webcollect after viewing the usage',
            ),
        cHAT_MESSAGING_WHATSAPP_DIRECT: () =>
            t('Enables the use of ChatMessaging WhatsApp direct features across MC'),
        pUSH_JB_SEND_WINDOW: () =>
            t('Enables JB send window feature for Push Notification activity'),
        sDE_SHARE_PERMISSION_CHECK_ENABLED_AMPSCRIPT: () =>
            t(
                'Enforce permission check when accessing SYNC DE from AMPScript. This is enbaled by defualt. See details on this KA. Knowledge Article Number: 000390979.',
            ),
        sDE_SHARE_PERMISSION_CHECK_ENABLED_QUERYACTIVITY: () =>
            t(
                'Enforce permission check when accessing SYNC DE from QUERYACTIVITY. This is enbaled by defualt. See details on this KA. Knowledge Article Number: 000390979.',
            ),
        cHAT_MESSAGING_UCP_PROVISIONING: () =>
            t(
                'Enables the use of ChatMessaging features across MC through UCP WhatsApp SKU Regsitration Webhook event',
            ),
        sMS_DLT_TEMPLATES: () => t('Enables DLT TEMPLATES for SMS.'),
        sMS_LINK_TRACKING_AND_SHORTENING: () =>
            t('Enables SMS Link Tracking and Shortening services'),
        jB_DISABLE_SMS_FALLBACK_DEFAULT: () =>
            t('Disable SMS Fallback for new journeys by default'),
        jB_HTS_DEFAULT: () => t('Enables HTS for new journeys by default'),
        sMS_LINK_SHORTENING_WITH_HEADER: () =>
            t('Enables SMS Link Tracking and Shortening services'),
        sMS_JB_MMS_ENABLED: () => t('Enables MMS in JourneyBuilder SMS'),
        mCE_Transformation: () =>
            t(
                'Enable to allow users to see Marketing on Core splash screen when logging into Marketing Cloud.',
            ),
    };
})();
