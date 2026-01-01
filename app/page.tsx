"use client";

import React, { useState, useRef, useEffect } from "react";
import puter from "@heyputer/puter.js";

// --- Types ---

type MessageType = "text" | "image" | "error" | "system";

type Message = {
  role: "user" | "assistant";
  type: MessageType;
  content: string;
  imageUrl?: string;
  originalImageUrl?: string;
};

type Mode = "chat" | "generate" | "edit";

type TextModel =
  | "gemini-3-flash-preview"
  | "gemini-3-pro-preview"
  | "gemini-2.5-pro"
  | "gemini-2.5-flash-lite"
  | "gemini-2.5-flash"
  | "gemini-2.0-flash-lite"
  | "gemini-2.0-flash"
  | "gemini-1.5-flash";

type ImageModel =
  | "gemini-3-pro-image-preview"
  | "gemini-2.5-flash-image-preview"
  | "gpt-image-1.5"
  | "gpt-image-1"
  | "gpt-image-1-mini"
  | "dall-e-3"
  | "dall-e-2";

// --- Constants ---

const TEXT_MODELS: TextModel[] = [
  "gemini-3-flash-preview",
  "gemini-3-pro-preview",
  "gemini-2.5-pro",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.0-flash-lite",
  "gemini-2.0-flash",
  "gemini-1.5-flash",
];

const IMAGE_MODELS: ImageModel[] = [
  "gemini-3-pro-image-preview",
  "gemini-2.5-flash-image-preview",
  "gpt-image-1.5",
  "gpt-image-1",
  "gpt-image-1-mini",
  "dall-e-3",
  "dall-e-2",
];

// --- Helper Functions ---

const convertImageToDataURL = (img: HTMLImageElement): string => {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not get canvas context");
  ctx.drawImage(img, 0, 0);
  return canvas.toDataURL("image/png");
};

const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      // Remove data URL prefix (e.g., "data:image/png;base64,")
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = (error) => reject(error);
  });
};

const convertFileToPngBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      // Resize if too large (max 1024x1024 for many APIs)
      let width = img.width;
      let height = img.height;
      const maxSize = 1024;
      
      if (width > maxSize || height > maxSize) {
        if (width > height) {
          height = (height / width) * maxSize;
          width = maxSize;
        } else {
          width = (width / height) * maxSize;
          height = maxSize;
        }
      }
      
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not get canvas context'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/png');
      resolve(dataUrl.split(',')[1]);
    };
    
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    
    img.src = url;
  });
};

const parsePuterError = (error: any): string => {
  // Check for specific Puter error structure
  if (
    error?.error?.code === "insufficient_funds" ||
    error?.error?.status === 402
  ) {
    return "Insufficient funds. Please add credits to your Puter account to use this feature.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  if (error && typeof error === "object") {
    // Check for nested error message structure from Puter
    if (error.error && error.error.message) {
      return error.error.message;
    }

    const json = JSON.stringify(error);
    if (json === "{}") {
      return "Puter authentication required. Please sign in when prompted by the Puter popup.";
    }
    return json;
  }

  return "Unknown error occurred";
};

// --- Main Component ---

export default function Home() {
  // --- State ---
  const [puterLoaded, setPuterLoaded] = useState<boolean>(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<Mode>("chat");
  const [textModel, setTextModel] = useState<TextModel>("gemini-3-pro-preview");
  const [imageModel, setImageModel] = useState<ImageModel>(
    "gemini-3-pro-image-preview"
  );
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedImagePreview, setUploadedImagePreview] = useState<
    string | null
  >(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Effects ---

  useEffect(() => {
    if (typeof puter === "undefined") {
      setPuterLoaded(false);
    } else {
      // Welcome message
      setMessages([
        {
          role: "assistant",
          type: "system",
          content:
            "👋 Welcome! I can help you with:\n\n• **Chat** - Have a conversation\n• **Generate** - Create images from text\n• **Edit** - Modify uploaded images\n\nChoose a mode and start chatting!",
        },
      ]);
    }
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // --- Handlers ---

  const handleModeChange = (newMode: Mode) => {
    setMode(newMode);
    setUploadedFile(null);
    setUploadedImagePreview(null);

    let modeMessage = "";
    if (newMode === "chat") {
      modeMessage = "💬 Chat mode activated. Ask me anything!";
    } else if (newMode === "generate") {
      modeMessage =
        "🎨 Image generation mode activated. Describe the image you want to create!";
    } else if (newMode === "edit") {
      modeMessage =
        "✏️ Image editing mode activated. Upload an image and tell me how to modify it!";
    }

    setMessages((prev) => [
      ...prev,
      { role: "assistant", type: "system", content: modeMessage },
    ]);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setUploadedFile(file);

      const reader = new FileReader();
      reader.onload = (ev) => {
        const preview = ev.target?.result as string;
        setUploadedImagePreview(preview);
        setMessages((prev) => [
          ...prev,
          {
            role: "user",
            type: "image",
            content: "Uploaded image for editing",
            imageUrl: preview,
          },
        ]);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async () => {
    if (!input.trim() || loading) return;

    if (mode === "edit" && !uploadedFile) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          type: "error",
          content: "⚠️ Please upload an image first!",
        },
      ]);
      return;
    }

    const userMsg: Message = { role: "user", type: "text", content: input };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      if (mode === "chat") {
        await handleChat(userMsg.content);
      } else if (mode === "generate") {
        await handleGenerate(userMsg.content);
      } else if (mode === "edit") {
        await handleEdit(userMsg.content);
      }
    } catch (err: unknown) {
      console.error("Error:", err);
      const errorMessage = parsePuterError(err);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          type: "error",
          content: `❌ Error: ${errorMessage}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleChat = async (prompt: string) => {
    try {
      const resp = await puter.ai.chat(prompt, { model: textModel });
      setMessages((prev) => [
        ...prev,
        { role: "assistant", type: "text", content: String(resp) },
      ]);
    } catch (error) {
      console.error("Chat error:", error);
      const errorMsg = parsePuterError(error);
      throw new Error(errorMsg);
    }
  };

  const handleGenerate = async (prompt: string) => {
    try {
      const imageElement = await puter.ai.txt2img(prompt, {
        model: imageModel,
      });

      if (imageElement instanceof HTMLImageElement) {
        if (!imageElement.complete) {
          await new Promise((resolve, reject) => {
            imageElement.onload = resolve;
            imageElement.onerror = reject;
          });
        }
        const dataUrl = convertImageToDataURL(imageElement);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            type: "image",
            content: "✨ Here's your generated image:",
            imageUrl: dataUrl,
          },
        ]);
      } else if (typeof imageElement === "string") {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            type: "image",
            content: "✨ Here's your generated image:",
            imageUrl: imageElement,
          },
        ]);
      }
    } catch (error) {
      console.error("Image generation error:", error);
      const errorMsg = parsePuterError(error);
      throw new Error(errorMsg);
    }
  };

  const handleEdit = async (prompt: string) => {
    if (!uploadedFile) return;

    try {
      // Convert to PNG and resize if needed (DALL-E 2 requires PNG and max 4MB)
      const base64 = await convertFileToPngBase64(uploadedFile);

      // DALL-E 3 does not support editing/inpainting. Fallback to DALL-E 2 if DALL-E 3 is selected.
      const modelToUse = imageModel === "dall-e-3" ? "dall-e-2" : imageModel;

      const editedImageElement = await puter.ai.txt2img(prompt, {
        model: modelToUse,
        input_image: base64,
        input_image_mime_type: 'image/png',
      });

      if (editedImageElement instanceof HTMLImageElement) {
        if (!editedImageElement.complete) {
          await new Promise((resolve, reject) => {
            editedImageElement.onload = resolve;
            editedImageElement.onerror = reject;
          });
        }
        const dataUrl = convertImageToDataURL(editedImageElement);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            type: "image",
            content: "✨ Here's your edited image:",
            imageUrl: dataUrl,
            originalImageUrl: uploadedImagePreview || undefined,
          },
        ]);
      } else if (typeof editedImageElement === "string") {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            type: "image",
            content: "✨ Here's your edited image:",
            imageUrl: editedImageElement,
            originalImageUrl: uploadedImagePreview || undefined,
          },
        ]);
      }
    } catch (error) {
      const errorMsg = parsePuterError(error);
      console.error("Image editing error:", errorMsg, error);
      throw new Error(errorMsg);
    }
  };

  // --- Render ---

  if (!puterLoaded) {
    return (
      <div style={styles.container}>
        <div style={styles.errorBox}>
          <h2>Puter.js not loaded</h2>
          <p>
            Please check your network connection or the bundle installation.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <div style={styles.chatContainer}>
        {/* Header */}
        <header style={styles.header}>
          <h1 style={styles.title}>🤖 Puter AI Assistant</h1>
          <p style={styles.subtitle}>Chat • Generate • Edit</p>
        </header>

        {/* Mode Selector */}
        <div style={styles.modeSelector}>
          <button
            onClick={() => handleModeChange("chat")}
            style={{
              ...styles.modeButton,
              ...(mode === "chat" ? styles.modeButtonActive : {}),
            }}
          >
            💬 Chat
          </button>
          <button
            onClick={() => handleModeChange("generate")}
            style={{
              ...styles.modeButton,
              ...(mode === "generate" ? styles.modeButtonActive : {}),
            }}
          >
            🎨 Generate
          </button>
          <button
            onClick={() => handleModeChange("edit")}
            style={{
              ...styles.modeButton,
              ...(mode === "edit" ? styles.modeButtonActive : {}),
            }}
          >
            ✏️ Edit
          </button>
        </div>

        {/* Settings */}
        <div style={styles.settings}>
          {mode === "chat" ? (
            <div style={styles.settingRow}>
              <label style={styles.settingLabel}>Model:</label>
              <select
                value={textModel}
                onChange={(e) => setTextModel(e.target.value as TextModel)}
                style={styles.settingSelect}
              >
                {TEXT_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div style={styles.settingRow}>
              <label style={styles.settingLabel}>Model:</label>
              <select
                value={imageModel}
                onChange={(e) => setImageModel(e.target.value as ImageModel)}
                style={styles.settingSelect}
              >
                {IMAGE_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Messages */}
        <div style={styles.messages}>
          {messages.map((msg, idx) => (
            <div
              key={idx}
              style={{
                ...styles.messageWrapper,
                justifyContent: msg.role === "user" ? "flex-end" : "flex-start",
              }}
            >
              <div
                style={{
                  ...styles.message,
                  ...(msg.role === "user"
                    ? styles.messageUser
                    : styles.messageAssistant),
                  ...(msg.type === "system" ? styles.messageSystem : {}),
                  ...(msg.type === "error" ? styles.messageError : {}),
                }}
              >
                {msg.type === "text" ||
                msg.type === "system" ||
                msg.type === "error" ? (
                  <div
                    style={styles.messageText}
                    dangerouslySetInnerHTML={{
                      __html: msg.content
                        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
                        .replace(/\*(.*?)\*/g, "<em>$1</em>")
                        .replace(/`(.*?)`/g, "<code>$1</code>")
                        .replace(/\n/g, "<br/>")
                        .replace(/• /g, "&bull; "),
                    }}
                  />
                ) : msg.type === "image" && msg.imageUrl ? (
                  <div>
                    <div style={styles.messageText}>{msg.content}</div>
                    {msg.originalImageUrl && msg.role === "assistant" && (
                      <div style={styles.imageComparison}>
                        <div style={styles.imageBox}>
                          <div style={styles.imageLabel}>Original</div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={msg.originalImageUrl}
                            alt="Original"
                            style={styles.messageImage}
                          />
                        </div>
                        <div style={styles.imageBox}>
                          <div style={styles.imageLabel}>Edited</div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={msg.imageUrl}
                            alt="Edited"
                            style={styles.messageImage}
                          />
                        </div>
                      </div>
                    )}
                    {!msg.originalImageUrl && (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={msg.imageUrl}
                          alt="Generated"
                          style={styles.messageImage}
                        />
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          ))}
          {loading && (
            <div
              style={{ ...styles.messageWrapper, justifyContent: "flex-start" }}
            >
              <div style={{ ...styles.message, ...styles.messageAssistant }}>
                <div style={styles.typing}>
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input Area */}
        <div style={styles.inputArea}>
          {mode === "edit" && (
            <div style={styles.uploadSection}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png, image/jpeg"
                onChange={handleFileUpload}
                style={{ display: "none" }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                style={styles.uploadButton}
              >
                📎 {uploadedFile ? "Change Image" : "Upload Image"}
              </button>
              {uploadedFile && (
                <span style={styles.fileName}>{uploadedFile.name}</span>
              )}
            </div>
          )}
          <div style={styles.inputRow}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                mode === "chat"
                  ? "Type your message..."
                  : mode === "generate"
                  ? "Describe the image you want..."
                  : "Describe how to edit the image..."
              }
              style={styles.input}
              rows={2}
            />
            <button
              onClick={handleSubmit}
              disabled={loading || !input.trim()}
              style={{
                ...styles.sendButton,
                opacity: loading || !input.trim() ? 0.5 : 1,
              }}
            >
              {loading ? "⏳" : "🚀"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Styles ---

const styles: { [key: string]: React.CSSProperties } = {
  container: {
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    backgroundColor: "#0f172a",
    minHeight: "100vh",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    padding: "20px",
  },
  chatContainer: {
    width: "100%",
    maxWidth: "900px",
    height: "90vh",
    backgroundColor: "#1e293b",
    borderRadius: "16px",
    boxShadow: "0 8px 32px rgba(0, 0, 0, 0.3)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  header: {
    textAlign: "center",
    padding: "24px",
    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    color: "#fff",
  },
  title: {
    margin: 0,
    fontSize: "28px",
    fontWeight: "bold",
  },
  subtitle: {
    margin: "8px 0 0 0",
    fontSize: "14px",
    opacity: 0.9,
  },
  modeSelector: {
    display: "flex",
    gap: "8px",
    padding: "16px",
    backgroundColor: "#0f172a",
    borderBottom: "1px solid #334155",
  },
  modeButton: {
    flex: 1,
    padding: "12px",
    border: "none",
    borderRadius: "8px",
    backgroundColor: "#334155",
    color: "#cbd5e1",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
    transition: "all 0.2s",
  },
  modeButtonActive: {
    backgroundColor: "#667eea",
    color: "#fff",
    transform: "scale(1.05)",
  },
  settings: {
    padding: "12px 16px",
    backgroundColor: "#1e293b",
    borderBottom: "1px solid #334155",
  },
  settingRow: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  settingLabel: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#94a3b8",
    minWidth: "60px",
  },
  settingSelect: {
    flex: 1,
    padding: "8px 12px",
    borderRadius: "6px",
    border: "1px solid #334155",
    backgroundColor: "#0f172a",
    color: "#e2e8f0",
    fontSize: "13px",
  },
  messages: {
    flex: 1,
    overflowY: "auto",
    padding: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  messageWrapper: {
    display: "flex",
    width: "100%",
  },
  message: {
    maxWidth: "80%",
    padding: "12px 16px",
    borderRadius: "12px",
    wordWrap: "break-word",
  },
  messageUser: {
    backgroundColor: "#667eea",
    color: "#fff",
    borderBottomRightRadius: "4px",
  },
  messageAssistant: {
    backgroundColor: "#334155",
    color: "#e2e8f0",
    borderBottomLeftRadius: "4px",
  },
  messageSystem: {
    backgroundColor: "#1e3a5f",
    color: "#93c5fd",
    maxWidth: "100%",
    textAlign: "center",
  },
  messageError: {
    backgroundColor: "#7f1d1d",
    color: "#fca5a5",
    maxWidth: "100%",
  },
  messageText: {
    lineHeight: "1.6",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  },
  messageImage: {
    marginTop: "8px",
    maxWidth: "100%",
    borderRadius: "8px",
    border: "2px solid #475569",
  },
  imageComparison: {
    display: "flex",
    gap: "12px",
    marginTop: "12px",
    flexWrap: "wrap",
  },
  imageBox: {
    flex: 1,
    minWidth: "150px",
  },
  imageLabel: {
    fontSize: "12px",
    fontWeight: "600",
    color: "#94a3b8",
    marginBottom: "6px",
    textAlign: "center",
  },
  typing: {
    display: "flex",
    gap: "4px",
    alignItems: "center",
    justifyContent: "center",
    padding: "8px",
  },
  inputArea: {
    padding: "16px",
    backgroundColor: "#0f172a",
    borderTop: "1px solid #334155",
  },
  uploadSection: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginBottom: "12px",
  },
  uploadButton: {
    padding: "8px 16px",
    borderRadius: "6px",
    border: "none",
    backgroundColor: "#475569",
    color: "#e2e8f0",
    fontSize: "13px",
    fontWeight: "600",
    cursor: "pointer",
    transition: "background-color 0.2s",
  },
  fileName: {
    fontSize: "13px",
    color: "#94a3b8",
    fontStyle: "italic",
  },
  inputRow: {
    display: "flex",
    gap: "12px",
    alignItems: "flex-end",
  },
  input: {
    flex: 1,
    padding: "12px",
    borderRadius: "8px",
    border: "1px solid #334155",
    backgroundColor: "#1e293b",
    color: "#e2e8f0",
    fontSize: "14px",
    resize: "none",
    fontFamily: "inherit",
  },
  sendButton: {
    padding: "12px 20px",
    borderRadius: "8px",
    border: "none",
    backgroundColor: "#667eea",
    color: "#fff",
    fontSize: "20px",
    cursor: "pointer",
    transition: "all 0.2s",
    minWidth: "60px",
  },
  errorBox: {
    textAlign: "center",
    padding: "40px",
    backgroundColor: "#7f1d1d",
    color: "#fca5a5",
    borderRadius: "12px",
  },
};
