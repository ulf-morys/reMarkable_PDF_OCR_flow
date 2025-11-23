"""
n8n Python Code Node: PDF Handwriting OCR using Mistral Pixtral

This Python script extracts handwritten text from PDF files using Mistral's Pixtral model.
Designed for n8n Python Code nodes.

Requirements:
- pdf2image
- requests
- Pillow

Install in n8n:
pip install pdf2image requests Pillow

Environment Variables:
- MISTRAL_API_KEY: Your Mistral API key
"""

import os
import base64
import json
import requests
from io import BytesIO
from datetime import datetime
from pdf2image import convert_from_bytes
from PIL import Image


def pdf_to_images(pdf_bytes):
    """
    Convert PDF to list of PIL Images
    """
    images = convert_from_bytes(pdf_bytes, dpi=300)  # High DPI for better OCR
    return images


def image_to_base64(image):
    """
    Convert PIL Image to base64 string
    """
    buffered = BytesIO()
    image.save(buffered, format="PNG")
    img_bytes = buffered.getvalue()
    return base64.b64encode(img_bytes).decode('utf-8')


def extract_text_with_mistral(image_base64, api_key, page_num=1):
    """
    Send image to Mistral Pixtral for OCR
    """
    url = "https://api.mistral.ai/v1/chat/completions"

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}"
    }

    payload = {
        "model": "pixtral-12b-2409",
        "messages": [
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": "Extract all handwritten text from this image. Preserve the structure and line breaks. Return only the extracted text, no additional commentary."
                    },
                    {
                        "type": "image_url",
                        "image_url": f"data:image/png;base64,{image_base64}"
                    }
                ]
            }
        ],
        "temperature": 0.0,
        "max_tokens": 4096
    }

    response = requests.post(url, headers=headers, json=payload)

    if response.status_code != 200:
        raise Exception(f"Mistral API error (page {page_num}): {response.status_code} - {response.text}")

    data = response.json()
    return data['choices'][0]['message']['content'].strip()


def process_pdf(pdf_bytes, api_key):
    """
    Main processing function
    """
    # Convert PDF to images
    print(f"Converting PDF to images...")
    images = pdf_to_images(pdf_bytes)
    print(f"Converted {len(images)} page(s)")

    # Process each page
    results = []
    for idx, image in enumerate(images):
        page_num = idx + 1
        print(f"Processing page {page_num}...")

        # Convert to base64
        image_base64 = image_to_base64(image)

        # Extract text
        extracted_text = extract_text_with_mistral(image_base64, api_key, page_num)

        results.append({
            "page": page_num,
            "text": extracted_text,
            "dimensions": {
                "width": image.width,
                "height": image.height
            }
        })

    return results


def format_as_markdown(results):
    """
    Format results as markdown
    """
    markdown = "# Extracted Handwritten Text\n\n"

    for result in results:
        markdown += f"## Page {result['page']}\n\n"
        markdown += result['text'] + "\n\n"
        markdown += "---\n\n"

    markdown += f"\n*Extracted on: {datetime.utcnow().isoformat()}Z*\n"
    markdown += "*Model: Mistral Pixtral 12B*\n"

    return markdown


# ========================================
# n8n Python Code Node Entry Point
# ========================================

# Get API key from environment
api_key = os.environ.get('MISTRAL_API_KEY')

if not api_key:
    raise Exception("MISTRAL_API_KEY environment variable not set")

# Get input from previous node
items = _input.all()
output = []

for item in items:
    try:
        # Get PDF binary data
        # Adjust based on your n8n workflow structure
        pdf_data = None

        if hasattr(item, 'binary'):
            # Try different binary field names
            if hasattr(item.binary, 'data'):
                pdf_data = item.binary.data.data
            elif hasattr(item.binary, 'attachment'):
                pdf_data = item.binary.attachment.data
            elif hasattr(item.binary, 'file'):
                pdf_data = item.binary.file.data

        # If binary data is base64 string, decode it
        if isinstance(pdf_data, str):
            pdf_bytes = base64.b64decode(pdf_data)
        elif isinstance(pdf_data, bytes):
            pdf_bytes = pdf_data
        else:
            raise Exception("Could not find PDF data in input")

        # Process PDF
        results = process_pdf(pdf_bytes, api_key)

        # Create markdown
        markdown = format_as_markdown(results)

        # Combine all text
        all_text = "\n\n".join([r['text'] for r in results])

        # Output
        output.append({
            "json": {
                "success": True,
                "totalPages": len(results),
                "extractedText": all_text,
                "markdown": markdown,
                "pages": results,
                "timestamp": datetime.utcnow().isoformat() + "Z",
                "model": "pixtral-12b-2409"
            }
        })

    except Exception as e:
        output.append({
            "json": {
                "success": False,
                "error": str(e),
                "timestamp": datetime.utcnow().isoformat() + "Z"
            }
        })

return output
