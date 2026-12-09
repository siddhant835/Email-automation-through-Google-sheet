# Email-automation-through-Google-sheet
Google Apps Script-based CSR email automation system with Gmail API integration, personalized bulk emails, follow-up management, duplicate detection, and a real-time Google Sheets performance dashboard.

# CSR Email Automation & Management Dashboard
### Mahesh Foundation | Google Apps Script | Gmail API | Google Sheets

## 📌 Project Overview

The **CSR Email Automation & Management Dashboard** is a Google Apps Script-based solution developed to streamline Corporate Social Responsibility (CSR) outreach, automate email communication, manage follow-ups, and monitor outreach performance through a centralized Google Sheets dashboard.

The system is designed to simplify the process of contacting companies and organizations for CSR partnerships, tracking email delivery, managing follow-up communications, identifying duplicate outreach records, and monitoring overall progress.

It integrates Google Sheets with Gmail using the Advanced Gmail API to provide personalized email campaigns, automated tracking, retry handling, and real-time dashboard reporting.

The project was developed for **Mahesh Foundation, Belagavi, Karnataka**, to improve the efficiency of CSR outreach operations and reduce repetitive manual work.

---

## 🎯 Project Objectives

- Automate initial CSR partnership emails.
- Personalize emails using spreadsheet data.
- Manage first and second follow-up communications.
- Maintain email delivery records and Gmail message IDs.
- Prevent duplicate outreach to the same recipient or organization.
- Monitor daily email activity and team performance.
- Track pending emails and estimate campaign completion.
- Identify companies with missing or invalid email addresses.
- Generate an organized CSR performance dashboard.
- Reduce manual administrative work through automation.

---

## 🚀 Key Features

### 1. Automated CSR Email Campaigns

The system sends personalized CSR partnership emails directly through Gmail.

Features include:
- Sends emails only to selected spreadsheet rows.
- Retrieves pre-written email drafts from Gmail.
- Automatically replaces placeholders with spreadsheet values.
- Supports primary recipients and secondary CC recipients.
- Supports HTML and plain-text email formats.
- Supports email attachments.
- Records email sending status.
- Stores Gmail Message IDs and Thread IDs.
- Skips previously sent emails.

**Default initial email subject:**

`CSR Partnership Proposal for the year 2026-2027 | Mahesh Foundation.`

### 2. Automated Follow-Up Management

The system supports two levels of follow-up communication.

**Follow-Up 1**
- Sends the first follow-up to recipients whose initial emails were successfully sent.
- Uses a dedicated Gmail draft.
- Maintains the original Gmail conversation thread.
- Records follow-up status, date, and Gmail Message ID.

**Follow-Up 2**
- Sends the second follow-up after Follow-Up 1 has been recorded as sent.
- Uses the first follow-up message as the reply reference.
- Maintains the existing Gmail conversation thread.
- Records its own status, timestamp, and message ID.

The system also includes a follow-up dropdown with:
- No Follow-up
- Follow-up 1
- Follow-up 2
- Completed

**Note:** The dashboard calculates a 15-day follow-up schedule, but the email-sending functions do not enforce a 15-day waiting restriction.

### 3. Intelligent Duplicate Detection

To reduce repeated communication, the script checks previous successful outreach records.

It identifies duplicates based on:
- Recipient email address.
- Company or organization name.

Duplicate records are automatically skipped and marked:

`⚠️ Duplicate — skipped`

Company names and email addresses are normalized before comparison to improve matching accuracy.

### 4. Advanced Gmail API Integration

The project uses the Gmail Advanced Service to send emails with greater control over message construction.

Technical capabilities:
- MIME email message generation.
- HTML and plain-text email support.
- Base64 encoding.
- Attachment handling.
- UTF-8 subject encoding.
- Gmail conversation threading.
- In-Reply-To and References headers.
- Gmail Message ID and Thread ID tracking.

### 5. Smart Retry and Rate-Limit Handling

The system includes error-handling mechanisms to improve sending reliability.

Features:
- Up to 5 retries for eligible errors.
- Exponential backoff for rate-limit errors.
- Progressive delays for other retryable errors.
- Special handling for daily sending-limit errors.
- 3-second delay between successful sends.
- Maximum 5-minute execution window.
- Stops processing when Gmail rejects further sending because of daily limits.
- Displays sending summaries after execution.

### 6. CSR Management Dashboard

A centralized Google Sheets dashboard automatically calculates and displays CSR outreach performance.

Dashboard sections include:

**Key Metrics**
- Total Entries
- Unique Companies
- Duplicate Entries
- Emails Sent

**Email Recovery Status**
Reads the `Mail_not_found` sheet and classifies company records based on cell background colours.

- Red background: New emails found but invalid.
- White background: New email IDs not found.
- Other colours are counted separately internally.

**Outreach Status**
Provides an overview of outreach progress.

**Progress Tracking**
Displays campaign progress and estimated completion information.

**Estimated Completion**
Calculates:
- Remaining emails.
- Average emails sent per working day.
- Estimated completion date.

The average is based on up to 30 recent active sending days, excluding Sundays and the configured leave date.

**Last 7 Days**
Summarizes:
- Initial emails sent.
- Follow-Up 1 emails sent.
- Follow-Up 2 emails sent.
- Total email activity.

**Daily Activity**
Tracks email communication activity over time.

**Team Performance**
Calculates team outreach performance using the configured performance data columns in the source spreadsheet.

**After 15 Days – Follow-Up 1 Tracker**
Displays:
- Yesterday's follow-up schedule.
- Today's follow-up schedule.
- Tomorrow's follow-up schedule.
- Total scheduled follow-ups.
- Already sent follow-ups.
- Pending follow-ups.

**Daily Follow-Up Schedule**
Generates a forward-looking follow-up schedule based on the 15-day follow-up rule and the current average outreach rate.

### 7. Email Recovery Monitoring

The dashboard includes a dedicated email recovery section connected to the `Mail_not_found` sheet.

It automatically counts:
- New email addresses found but invalid.
- Companies for which email IDs could not be found.

The colour classification uses the background colour of the company-name cell.

An automatic refresh mechanism updates the dashboard when the `Mail_not_found` sheet is edited, with a 15-second debounce interval.

Both simple and installable edit-trigger mechanisms are included.

### 8. Remaining Email Tracking

The system calculates remaining initial outreach emails using **Column J**.

A row is considered remaining when its Column J value is blank.

This provides a separate tracking mechanism for pending outreach and is used in the estimated completion calculation.

### 9. Company Repetition Analysis

The project includes a company repetition analysis utility.

It identifies organizations appearing three or more times in the source spreadsheet.

Results are:
- Grouped by normalized company name.
- Sorted by repetition count.
- Displayed through a report.

### 10. Administrative and Diagnostic Utilities

Additional tools are included for spreadsheet maintenance and troubleshooting.

- Refresh CSR Dashboard.
- Renumber Column A (1 to N).
- Create Follow-Up Dropdown.
- Clean Bogus Follow-Up Dates.
- Check Remaining Email Quota.
- Diagnose Gmail API connectivity.
- Diagnose recipient and CC columns.
- Debug spreadsheet columns.
- List spreadsheet tabs and their GIDs.

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| Google Apps Script | Core automation logic |
| JavaScript (ES6+) | Application programming |
| Google Sheets | Outreach database and dashboard |
| Gmail | Email communication |
| Gmail Advanced Service | Email sending and threading |
| GmailApp | Gmail draft retrieval |
| SpreadsheetApp | Spreadsheet operations |
| Google Apps Script Triggers | Automatic dashboard refresh |

---

## ⚙️ How the System Works

1. CSR company and recipient information is maintained in Google Sheets.
2. An administrator prepares email templates as Gmail drafts.
3. The user selects the required spreadsheet rows.
4. The script retrieves the corresponding Gmail draft.
5. Spreadsheet values replace the email template placeholders.
6. The system checks previous sending records and validates recipients.
7. Eligible emails are sent through the Gmail API.
8. Sending status, timestamps, Message IDs, and Thread IDs are saved in the spreadsheet.
9. Follow-up emails are sent through the corresponding Gmail conversation threads.
10. The CSR dashboard calculates and displays outreach performance.

---

## 📋 Spreadsheet Requirements

The source spreadsheet uses column headers to identify the required information.

Important headers include:

- Recipient
- secondary
- Name
- Company / Company Name / Organization
- Email Sent
- Email Sent Date & Time
- Initial Gmail Message ID
- Gmail Thread ID
- Follow Up
- Follow Up 1 Sent
- Follow Up 1 Date & Time
- Follow Up 1 Gmail Message ID
- Follow Up 2 Sent
- Follow Up 2 Date & Time
- Follow Up 2 Gmail Message ID

Some header aliases are supported to accommodate different spreadsheet naming conventions.

**Important:** The dashboard's remaining-email calculation specifically uses Column J, while the email-sending functions locate most fields through their header names.

---

## 🔧 Installation and Configuration

### Step 1: Prepare Google Sheets

Create a Google Spreadsheet containing:

- Source data sheet.
- CSR Dashboard sheet.
- Mail_not_found sheet.

### Step 2: Open Google Apps Script

1. Open the Google Spreadsheet.
2. Navigate to Extensions → Apps Script.
3. Add the project code to the Apps Script editor.
4. Save the project.

### Step 3: Configure Spreadsheet IDs

Update the configuration object with your own spreadsheet ID and sheet GIDs.

### Step 4: Enable Gmail Advanced Service

1. Open Apps Script.
2. Navigate to Services.
3. Add the Gmail API Advanced Service.
4. Ensure the associated Google Cloud project has the Gmail API enabled.

### Step 5: Prepare Gmail Drafts

Create three Gmail drafts using the exact subjects configured in the script:

- CSR Partnership Proposal for the year 2026-2027 | Mahesh Foundation.
- Follow-up 1 - Mahesh Foundation
- Follow-up 2 - Mahesh Foundation

Use spreadsheet column names as placeholders, for example:

`{{Name}}`

`{{Company}}`

### Step 6: Authorize Permissions

Run the necessary functions and grant the requested Google account permissions.

### Step 7: Start Using the System

Refresh the spreadsheet to load the custom menus:

- Mail Merge
- CSR Dashboard

Select spreadsheet rows and use the relevant menu options.

---

## 📊 Project Highlights

- End-to-end CSR email outreach automation.
- Personalized Gmail campaigns.
- Two-level follow-up management.
- Gmail conversation threading.
- Duplicate organization detection.
- Automated performance reporting.
- Email recovery monitoring.
- Daily activity tracking.
- Estimated campaign completion.
- Team performance monitoring.
- Automated dashboard refresh.
- Retry and quota handling.

---

## 🌍 Real-World Application

This project is designed to support NGO CSR departments and organizations that regularly communicate with companies, institutions, and potential CSR partners.

It helps centralize outreach activities, maintain communication records, monitor follow-ups, and understand campaign performance without relying on multiple manual tracking processes.

The system demonstrates how Google Workspace automation can be used to improve operational efficiency in nonprofit organizations.

---

## 🔮 Future Enhancements

Potential improvements include:

- Automated scheduled follow-up execution.
- Advanced email validation and recovery.
- Interactive dashboard filters.
- Advanced team-wise performance analytics.
- Automated daily and weekly reports.
- Email response detection.
- Integration with CRM systems.
- Advanced outreach analytics.

---

## 👨‍💻 Developer

**Developed by:** Siddhant Pardeshi

**Role:** Website Developer | AI & Automation Specialist

**Organization:** Mahesh Foundation

**Location:** Belagavi, Karnataka, India

---

## 📄 License

This project is intended for educational and organizational automation purposes. A license should be added before public redistribution.

---

**Built with Google Apps Script to make CSR outreach smarter, faster, and more organized.**
