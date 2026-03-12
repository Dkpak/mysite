import os
from flask import Flask, render_template, request, send_file, jsonify
from io import BytesIO
import zipfile
from pypdf import PdfWriter, PdfReader
from pdf2docx import Converter
from PIL import Image
import fitz 

# Check for Word support
try:
    from docx2pdf import convert as docx2pdf
except ImportError:
    docx2pdf = None

app = Flask(__name__)

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/process', methods=['POST'])
def handle_upload():
    try:
        # Get data from frontend
        tool = request.form.get('tool')
        val = request.form.get('user_input')
        save_name = request.form.get('custom_name')
        
        # Check toggles
        is_rev = request.form.get('is_reverse') == 'true'
        img_fmt = request.form.get('img_format', 'jpg')
        
        uploaded_files = request.files.getlist('files')

        if not uploaded_files or not tool:
            return jsonify({'error': 'Missing files'}), 400

        out_buffer = BytesIO()
        pdf_writer = PdfWriter()
        final_name = "document.pdf"

        # --- Security Tools ---
        if tool == 'security':
            reader = PdfReader(uploaded_files[0])
            if is_rev:
                # Unlock mode
                if reader.is_encrypted:
                    reader.decrypt(val)
                pdf_writer.append_pages_from_reader(reader)
                final_name = "unlocked.pdf"
            else:
                # Protect mode
                pdf_writer.append_pages_from_reader(reader)
                if val:
                    pdf_writer.encrypt(val)
                final_name = "protected.pdf"
            
            pdf_writer.write(out_buffer)

        # --- Word Tools ---
        elif tool == 'word_tools':
            temp_pdf = "temp.pdf"
            temp_docx = "temp.docx"
            
            if is_rev: # Docx to PDF
                if not docx2pdf:
                    return jsonify({'error': 'Server missing Word lib'}), 500
                
                uploaded_files[0].save(temp_docx)
                docx2pdf(temp_docx, temp_pdf)
                with open(temp_pdf, "rb") as f:
                    out_buffer.write(f.read())
                final_name = "converted.pdf"
            
            else: # PDF to Word
                uploaded_files[0].save(temp_pdf)
                cv = Converter(temp_pdf)
                cv.convert(out_buffer)
                cv.close()
                final_name = "converted.docx"
            
            # Cleanup temp files
            if os.path.exists(temp_pdf): os.remove(temp_pdf)
            if os.path.exists(temp_docx): os.remove(temp_docx)

        # --- Image Tools ---
        elif tool == 'img_tools':
            if is_rev: # PDF to Images
                pdf_data = uploaded_files[0].read()
                doc = fitz.open(stream=pdf_data, filetype="pdf")
                
                with zipfile.ZipFile(out_buffer, "a", zipfile.ZIP_DEFLATED, False) as zf:
                    for i, page in enumerate(doc):
                        pix = page.get_pixmap()
                        img_bytes = pix.tobytes(img_fmt)
                        ext = "png" if img_fmt == "png" else "jpg"
                        zf.writestr(f"image_{i+1}.{ext}", img_bytes)
                final_name = "images.zip"
            
            else: # Images to PDF
                first_img = Image.open(uploaded_files[0]).convert('RGB')
                other_imgs = [Image.open(f).convert('RGB') for f in uploaded_files[1:]]
                first_img.save(out_buffer, format='PDF', save_all=True, append_images=other_imgs)
                final_name = "photos.pdf"

        # --- Standard Operations ---
        elif tool == 'merge':
            for f in uploaded_files:
                pdf_writer.append(PdfReader(f))
            pdf_writer.write(out_buffer)

        elif tool == 'split':
            reader = PdfReader(uploaded_files[0])
            with zipfile.ZipFile(out_buffer, "a", zipfile.ZIP_DEFLATED, False) as zf:
                for i, page in enumerate(reader.pages):
                    single = PdfWriter()
                    single.add_page(page)
                    tmp = BytesIO()
                    single.write(tmp)
                    zf.writestr(f"page_{i+1}.pdf", tmp.getvalue())
            final_name = "split_pages.zip"

        elif tool == 'extract':
            reader = PdfReader(uploaded_files[0])
            pages_to_keep = []
            if val:
                # Support commas AND ranges (e.g. "1, 3-5")
                for part in val.split(','):
                    part = part.strip()
                    if '-' in part:
                        try:
                            start, end = map(int, part.split('-'))
                            # Python is 0-indexed, user is 1-indexed
                            pages_to_keep.extend(range(start-1, end))
                        except: pass
                    elif part.isdigit():
                        pages_to_keep.append(int(part)-1)
            
            # Add selected pages
            for p in pages_to_keep:
                if 0 <= p < len(reader.pages):
                    pdf_writer.add_page(reader.pages[p])
            
            pdf_writer.write(out_buffer)

        elif tool == 'compress':
            reader = PdfReader(uploaded_files[0])
            pdf_writer.append_pages_from_reader(reader)
            for p in pdf_writer.pages:
                p.compress_content_streams()
            pdf_writer.write(out_buffer)

        elif tool == 'rotate':
            reader = PdfReader(uploaded_files[0])
            for page in reader.pages:
                page.rotate(90)
                pdf_writer.add_page(page)
            pdf_writer.write(out_buffer)

        elif tool in ['odd', 'even']:
            reader = PdfReader(uploaded_files[0])
            start = 0 if tool == 'odd' else 1
            for i in range(start, len(reader.pages), 2):
                pdf_writer.add_page(reader.pages[i])
            pdf_writer.write(out_buffer)
            
        elif tool == 'rearrange':
            reader = PdfReader(uploaded_files[0])
            if val:
                try:
                    order = [int(x.strip())-1 for x in val.split(',') if x.strip().isdigit()]
                    for p in order:
                        if 0 <= p < len(reader.pages):
                            pdf_writer.add_page(reader.pages[p])
                except: pass
            pdf_writer.write(out_buffer)

        # Send back file
        out_buffer.seek(0)
        
        mime_type = 'application/pdf'
        if final_name.endswith('.zip'): mime_type = 'application/zip'
        elif final_name.endswith('.docx'): mime_type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

        # Use custom name if provided
        if save_name and save_name.strip():
            final_name = save_name.strip()
            # fix extension
            correct_ext = mime_type.split('/')[-1].replace('vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx')
            if correct_ext == 'zip' and not final_name.endswith('.zip'): final_name += '.zip'
            if correct_ext == 'pdf' and not final_name.endswith('.pdf'): final_name += '.pdf'
            if correct_ext == 'docx' and not final_name.endswith('.docx'): final_name += '.docx'

        return send_file(out_buffer, as_attachment=True, download_name=final_name, mimetype=mime_type)

    except Exception as e:
        print(f"Error: {e}")
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True)