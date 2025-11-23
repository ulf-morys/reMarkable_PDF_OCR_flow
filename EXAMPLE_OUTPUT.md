# Example Output

This document shows example outputs from the Mistral PDF OCR workflow.

## JSON Output Example

When the OCR process completes successfully, you'll receive a JSON object like this:

```json
{
  "success": true,
  "totalPages": 2,
  "extractedText": "Meeting Notes - Q4 Planning\n\nAgenda:\n1. Review current metrics\n2. Discuss new features\n3. Timeline for launch\n\nAction Items:\n- John: Prepare mockups by Friday\n- Sarah: Review user feedback\n- Mike: Update deployment docs\n\nNext meeting: Dec 1st @ 2pm",
  "markdown": "# Extracted Handwritten Text\n\n## Page 1\n\nMeeting Notes - Q4 Planning\n\nAgenda:\n1. Review current metrics\n2. Discuss new features\n3. Timeline for launch\n\n---\n\n## Page 2\n\nAction Items:\n- John: Prepare mockups by Friday\n- Sarah: Review user feedback\n- Mike: Update deployment docs\n\nNext meeting: Dec 1st @ 2pm\n\n---\n\n*Extracted on: 2025-11-23T14:30:00.000Z*\n*Model: Mistral Pixtral 12B*",
  "pages": [
    {
      "page": 1,
      "text": "Meeting Notes - Q4 Planning\n\nAgenda:\n1. Review current metrics\n2. Discuss new features\n3. Timeline for launch",
      "dimensions": {
        "width": 1654,
        "height": 2339
      }
    },
    {
      "page": 2,
      "text": "Action Items:\n- John: Prepare mockups by Friday\n- Sarah: Review user feedback\n- Mike: Update deployment docs\n\nNext meeting: Dec 1st @ 2pm",
      "dimensions": {
        "width": 1654,
        "height": 2339
      }
    }
  ],
  "timestamp": "2025-11-23T14:30:00.000Z",
  "model": "pixtral-12b-2409"
}
```

## Markdown Output Example

The markdown output is also included in the JSON above under the `markdown` key. When rendered, it looks like this:

---

# Extracted Handwritten Text

## Page 1

Meeting Notes - Q4 Planning

Agenda:
1. Review current metrics
2. Discuss new features
3. Timeline for launch

---

## Page 2

Action Items:
- John: Prepare mockups by Friday
- Sarah: Review user feedback
- Mike: Update deployment docs

Next meeting: Dec 1st @ 2pm

---

*Extracted on: 2025-11-23T14:30:00.000Z*
*Model: Mistral Pixtral 12B*

---

## Error Output Example

If something goes wrong, you'll receive an error response:

```json
{
  "success": false,
  "error": "Mistral API error (page 1): 401 - Invalid API key",
  "timestamp": "2025-11-23T14:30:00.000Z"
}
```

## Usage in n8n

### Accessing the extracted text

In subsequent n8n nodes, you can access the data using these expressions:

```javascript
// Get all extracted text
{{ $json.extractedText }}

// Get markdown formatted text
{{ $json.markdown }}

// Get text from specific page
{{ $json.pages[0].text }}

// Get total number of pages
{{ $json.totalPages }}

// Check if successful
{{ $json.success }}
```

### Example: Send to Notion

```javascript
// In Notion node, set page content:
{
  "properties": {
    "Title": "OCR Result - {{ $now.format('YYYY-MM-DD') }}",
    "Content": "{{ $json.markdown }}"
  }
}
```

### Example: Send to Slack

```javascript
// In Slack node:
*New Handwritten Note Processed*

📄 Pages: {{ $json.totalPages }}
📅 Date: {{ $json.timestamp }}

*Extracted Text:*
```
{{ $json.extractedText }}
```
```

### Example: Send to Webhook

```javascript
// POST to webhook:
{
  "source": "pdf_ocr",
  "text": "{{ $json.extractedText }}",
  "pages": {{ $json.totalPages }},
  "metadata": {
    "model": "{{ $json.model }}",
    "timestamp": "{{ $json.timestamp }}"
  }
}
```

## Notes

- The `extractedText` field contains all text from all pages concatenated
- The `markdown` field includes formatted output with page numbers and metadata
- The `pages` array contains individual page results with dimensions
- Always check `success` field before processing the data
- Timestamps are in ISO 8601 format (UTC)
