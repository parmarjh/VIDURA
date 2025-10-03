import streamlit as st
import cv2
import numpy as np
from PIL import Image
import os
from datetime import datetime
import glob

def create_folders():
    """Create necessary folders if they don't exist"""
    if not os.path.exists("captured_images"):
        os.makedirs("captured_images")

def get_saved_images():
    """Get list of all saved images"""
    return glob.glob("captured_images/*.jpg")

def main():
    st.title("Vidura - Camera App")
    st.write("A streamlit interface for camera capture and image processing")

    # Create necessary folders
    create_folders()

    # Add a sidebar
    st.sidebar.title("Controls")
    
    # Tabs for Camera and Gallery
    tab1, tab2 = st.tabs(["📸 Camera", "🖼️ Gallery"])
    
    with tab1:
        # Camera input
        img_file_buffer = st.camera_input("Take a picture")
        
        if img_file_buffer is not None:
            # Convert the file buffer to bytes
            bytes_data = img_file_buffer.getvalue()
            
            # Convert to a numpy array
            img = cv2.imdecode(np.frombuffer(bytes_data, np.uint8), cv2.IMREAD_COLOR)
            
            # Display some options for image processing
            st.sidebar.subheader("Image Processing")
            
            processed_img = img.copy()
            
            # Add some basic image processing options
            if st.sidebar.checkbox("Apply Grayscale"):
                processed_img = cv2.cvtColor(processed_img, cv2.COLOR_BGR2GRAY)
                st.image(processed_img, caption="Processed Image (Grayscale)")
            
            if st.sidebar.checkbox("Apply Blur"):
                blur_amount = st.sidebar.slider("Blur amount", 1, 11, 3, step=2)
                processed_img = cv2.GaussianBlur(processed_img, (blur_amount, blur_amount), 0)
                st.image(processed_img, caption="Processed Image (Blur)")
            
            # Save image options
            st.sidebar.subheader("Save Options")
            custom_filename = st.sidebar.text_input("Filename (optional)", "")
            
            # Save image button with custom filename
            if st.sidebar.button("Save Image"):
                # Generate filename
                timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                filename = custom_filename if custom_filename else f"image_{timestamp}"
                filename = f"captured_images/{filename}.jpg"
                
                # Ensure filename is unique
                counter = 1
                original_filename = filename
                while os.path.exists(filename):
                    name, ext = os.path.splitext(original_filename)
                    filename = f"{name}_{counter}{ext}"
                    counter += 1
                
                # Convert BGR to RGB if necessary
                if len(processed_img.shape) == 3:
                    processed_img = cv2.cvtColor(processed_img, cv2.COLOR_BGR2RGB)
                
                # Convert to PIL Image
                img_pil = Image.fromarray(processed_img)
                
                # Save the image
                img_pil.save(filename)
                st.sidebar.success(f"Image saved as '{os.path.basename(filename)}'")

    with tab2:
        st.subheader("Saved Images Gallery")
        saved_images = get_saved_images()
        
        if not saved_images:
            st.write("No saved images yet.")
        else:
            # Create a grid layout for images
            cols = st.columns(3)
            for idx, image_path in enumerate(saved_images):
                with cols[idx % 3]:
                    img = Image.open(image_path)
                    st.image(img, caption=os.path.basename(image_path), use_column_width=True)
                    
                    # Delete button for each image
                    if st.button(f"Delete", key=f"del_{idx}"):
                        os.remove(image_path)
                        st.experimental_rerun()

if __name__ == "__main__":
    main()