/**
 * Simplified n8n Code Node: PDF Handwriting OCR using Mistral
 *
 * This is a simplified version for n8n's Code node.
 * Paste this code directly into an n8n "Code" node.
 *
 * Input: PDF binary data from email attachment
 * Output: JSON with extracted text + markdown file
 */

// Get Mistral API key from credentials or environment
const MISTRAL_API_KEY = $env.MISTRAL_API_KEY ||
                       $node.parameter?.mistralApiKey ||
                       'your-mistral-api-key-here';

/**
 * Convert PDF page to base64 image using pdf-lib
 */
async function pdfPageToBase64(pdfBytes, pageIndex = 0) {
  const { PDFDocument } = await import('pdf-lib');

  // Load the PDF
  const pdfDoc = await PDFDocument.load(pdfBytes);

  // Create a new PDF with just this page
  const newPdfDoc = await PDFDocument.create();
  const [copiedPage] = await newPdfDoc.copyPages(pdfDoc, [pageIndex]);
  newPdfDoc.addPage(copiedPage);

  // Convert to bytes
  const singlePageBytes = await newPdfDoc.save();

  // For actual image conversion, you would use pdf2pic or similar
  // For now, we'll use the PDF bytes directly (Mistral can handle PDFs)
  return Buffer.from(singlePageBytes).toString('base64');
}

/**
 * Extract text using Mistral Pixtral
 */
async function extractTextWithMistral(imageBase64) {
  const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${MISTRAL_API_KEY}`
    },
    body: JSON.stringify({
      model: 'pixtral-12b-2409',
      messages: [{
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'Please extract ALL handwritten text from this image. Preserve the original structure, line breaks, and formatting as much as possible. Return only the extracted text without any additional commentary.'
          },
          {
            type: 'image_url',
            image_url: `data:image/png;base64,${imageBase64}`
          }
        ]
      }],
      temperature: 0.0,
      max_tokens: 4096
    })
  });

  if (!response.ok) {
    throw new Error(`Mistral API error: ${response.status} ${await response.text()}`);
  }

  const data = await response.json();
  return data.choices[0].message.content.trim();
}

// ========================================
// Main Execution
// ========================================

const items = $input.all();
const output = [];

for (let i = 0; i < items.length; i++) {
  const item = items[i];

  try {
    // Get PDF binary data
    // Adjust these paths based on your workflow
    const pdfData = item.binary?.data?.data ||
                   item.binary?.attachment?.data ||
                   item.binary?.file?.data;

    if (!pdfData) {
      throw new Error('No PDF binary data found');
    }

    // Convert buffer if needed
    const pdfBuffer = Buffer.isBuffer(pdfData) ? pdfData : Buffer.from(pdfData);

    // For simplicity, convert entire PDF to base64
    // In production, you'd process page by page
    const pdfBase64 = pdfBuffer.toString('base64');

    // Extract text using Mistral
    const extractedText = await extractTextWithMistral(pdfBase64);

    // Format as markdown
    const markdown = `# Extracted Handwritten Text\n\n${extractedText}\n\n---\n\n*Extracted on: ${new Date().toISOString()}*\n*Using: Mistral Pixtral 12B*`;

    // Output both JSON and markdown
    output.push({
      json: {
        success: true,
        extractedText: extractedText,
        markdown: markdown,
        timestamp: new Date().toISOString(),
        model: 'pixtral-12b-2409'
      }
    });

  } catch (error) {
    output.push({
      json: {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString()
      }
    });
  }
}

return output;
