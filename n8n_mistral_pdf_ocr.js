/**
 * n8n Code Node: PDF Handwriting OCR using Mistral Pixtral
 *
 * This code extracts handwritten text from PDF files using Mistral's Pixtral model.
 * Designed to be used in an n8n workflow triggered by incoming emails with PDF attachments.
 *
 * Requirements:
 * - Mistral API key (set in n8n credentials or environment variable)
 * - PDF file as input (from email attachment)
 *
 * Returns:
 * - JSON with extracted text
 * - Markdown formatted text
 */

const pdf = require('pdf-parse');
const { createCanvas, loadImage } = require('canvas');
const pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');

/**
 * Convert PDF to base64 images (one per page)
 */
async function pdfToImages(pdfBuffer) {
  const images = [];

  // Load PDF
  const loadingTask = pdfjsLib.getDocument({ data: pdfBuffer });
  const pdfDocument = await loadingTask.promise;

  // Process each page
  for (let pageNum = 1; pageNum <= pdfDocument.numPages; pageNum++) {
    const page = await pdfDocument.getPage(pageNum);
    const viewport = page.getViewport({ scale: 2.0 }); // Higher scale for better OCR

    // Create canvas
    const canvas = createCanvas(viewport.width, viewport.height);
    const context = canvas.getContext('2d');

    // Render PDF page to canvas
    await page.render({
      canvasContext: context,
      viewport: viewport
    }).promise;

    // Convert canvas to base64
    const imageBase64 = canvas.toDataURL('image/png').split(',')[1];

    images.push({
      page: pageNum,
      base64: imageBase64,
      width: viewport.width,
      height: viewport.height
    });
  }

  return images;
}

/**
 * Send image to Mistral Pixtral for OCR
 */
async function extractTextFromImage(imageBase64, mistralApiKey, pageNumber) {
  const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${mistralApiKey}`
    },
    body: JSON.stringify({
      model: 'pixtral-12b-2409', // Mistral's vision model
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Extract all handwritten text from this image. Return only the extracted text, preserving line breaks and structure. If there is no text, return "No text found".'
            },
            {
              type: 'image_url',
              image_url: `data:image/png;base64,${imageBase64}`
            }
          ]
        }
      ],
      temperature: 0.0, // Deterministic output for OCR
      max_tokens: 4096
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Mistral API error (page ${pageNumber}): ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

/**
 * Main function - extract handwriting from PDF
 */
async function extractHandwritingFromPDF(pdfBuffer, mistralApiKey) {
  // Convert PDF to images
  console.log('Converting PDF to images...');
  const images = await pdfToImages(pdfBuffer);
  console.log(`Converted ${images.length} page(s) to images`);

  // Extract text from each page
  const results = [];
  for (const image of images) {
    console.log(`Processing page ${image.page}...`);
    const extractedText = await extractTextFromImage(
      image.base64,
      mistralApiKey,
      image.page
    );

    results.push({
      page: image.page,
      text: extractedText,
      dimensions: {
        width: image.width,
        height: image.height
      }
    });
  }

  return results;
}

/**
 * Format results as markdown
 */
function formatAsMarkdown(results) {
  let markdown = '# Extracted Handwritten Text\n\n';

  for (const result of results) {
    markdown += `## Page ${result.page}\n\n`;
    markdown += result.text + '\n\n';
    markdown += '---\n\n';
  }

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
    const pdfBuffer = item.binary?.data?.data ||
                     item.binary?.attachment?.data ||
                     Buffer.from(item.json.pdfBase64, 'base64');

    if (!pdfBuffer) {
      throw new Error('No PDF data found in input. Check your email attachment configuration.');
    }

    // Extract handwriting
    const results = await extractHandwritingFromPDF(pdfBuffer, mistralApiKey);

    // Format as markdown
    const markdown = formatAsMarkdown(results);

    // Combine all text
    const allText = results.map(r => r.text).join('\n\n');

    // Return both JSON and markdown
    outputItems.push({
      json: {
        success: true,
        totalPages: results.length,
        extractedText: allText,
        pages: results,
        timestamp: new Date().toISOString()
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
