import Tesseract from "tesseract.js";

export const extractTextFromImage = async (imageBuffer: Buffer): Promise<string> => {
  try {
    const { data: { text } } = await Tesseract.recognize(
      imageBuffer,
      "eng",
      {
        logger: m => console.log(m) // Optional: for debugging
      }
    );
    return text;
  } catch (error) {
    console.error("Tesseract OCR error:", error);
    throw new Error("Failed to extract text from image");
  }
};
