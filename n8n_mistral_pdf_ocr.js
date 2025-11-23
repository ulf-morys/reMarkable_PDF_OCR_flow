/**
 * n8n Code Node: PDF Handwriting OCR using Mistral Pixtral
 *
 * This code extracts handwritten text from PDF files using Mistral's Pixtral model.
 * Designed to be used in an n8n workflow triggered by incoming emails with PDF attachments.
 *
 * ✅ NO EXTERNAL DEPENDENCIES REQUIRED - Works in n8n's sandboxed environment
 * ✅ Uses Mistral's native PDF processing (no conversion needed)
 *
 * Requirements:
 * - Mistral API key (set in n8n credentials or environment variable)
 * - PDF file as input (from email attachment)
 *
 * Returns:
 * - JSON with extracted text
 * - Markdown formatted text
 */

/**
 * Send PDF directly to Mistral Pixtral for OCR
 * Mistral's Pixtral model can process PDFs natively without conversion
 */
async function extractTextFromPDF(pdfBase64, mistralApiKey) {
  const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${mistralApiKey}`
    },
    body: JSON.stringify({
      model: 'pixtral-12b-2409', // Mistral's vision model with PDF support
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Extract all handwritten text from this PDF document. Preserve the structure and formatting as much as possible. If there are multiple pages, clearly separate them. Return only the extracted text. If there is no text, return "No text found".'
            },
            {
              type: 'document',
              document: {
                data: pdfBase64,
                type: 'application/pdf'
              }
            }
          ]
        }
      ],
      temperature: 0.0, // Deterministic output for OCR
      max_tokens: 16000 // Increased for multi-page PDFs
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Mistral API error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

/**
 * Format results as markdown
 */
function formatAsMarkdown(extractedText) {
  let markdown = '# Extracted Handwritten Text\n\n';
  markdown += extractedText + '\n\n';
  markdown += '---\n\n';
  markdown += `*Extracted at: ${new Date().toISOString()}*\n`;
  return markdown;
}

// ========================================
// n8n Code Node Entry Point
// ========================================

// Get input data from previous node
const items = $input.all();

// Get Mistral API key (set in n8n credentials or environment)
// Option 1: From n8n credentials
const mistralApiKey = $credentials?.mistralApi?.apiKey ||
                     // Option 2: From environment variable
                     $env.MISTRAL_API_KEY ||
                     // Option 3: From workflow parameter
                     $node.parameters.mistralApiKey;

if (!mistralApiKey) {
  throw new Error('Mistral API key not found. Please set it in credentials or environment variable.');
}

// Process all items (typically just one PDF from email)
const outputItems = [];

for (const item of items) {
  try {
    // Get PDF buffer from email attachment
    // Adjust the path based on your n8n workflow structure
    let pdfBuffer = item.binary?.data?.data ||
                    item.binary?.attachment?.data ||
                    item.binary?.pdf?.data;

    // If buffer is not found, try to get base64 string from JSON
    let pdfBase64;
    if (pdfBuffer) {
      // Convert buffer to base64
      pdfBase64 = pdfBuffer.toString('base64');
    } else if (item.json?.pdfBase64) {
      // Already in base64 format
      pdfBase64 = item.json.pdfBase64;
    } else {
      throw new Error('No PDF data found in input. Check your email attachment configuration.');
    }

    console.log('Sending PDF to Mistral Pixtral for OCR...');

    // Extract handwriting directly from PDF
    const extractedText = await extractTextFromPDF(pdfBase64, mistralApiKey);

    console.log('OCR completed successfully');

    // Format as markdown
    const markdown = formatAsMarkdown(extractedText);

    // Return both JSON and markdown
    outputItems.push({
      json: {
        success: true,
        extractedText: extractedText,
        timestamp: new Date().toISOString(),
        model: 'pixtral-12b-2409'
      },
      binary: {
        markdown: {
          data: Buffer.from(markdown).toString('base64'),
          mimeType: 'text/markdown',
          fileName: 'extracted_text.md'
        }
      }
    });

  } catch (error) {
    console.error('OCR Error:', error.message);

    // Return error information
    outputItems.push({
      json: {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString()
      }
    });
  }
}

return outputItems;
