
/* ============================================================
   ChatAUR — PROFESSIONAL AI WORKSPACE
   Version 4.0
   Compatible with existing ChatAUR index.html and CSS

   FEATURES
   - AI conversations with context
   - Automatic conversation titles
   - Rename, delete and search chats
   - Edit user messages and regenerate
   - Copy user and assistant messages
   - Regenerate assistant responses
   - Automatic image generation
   - Image understanding through vision API
   - Image attachments and previews
   - Text and CSV file reading
   - Markdown-style response rendering
   - Code block copy buttons
   - Stop generation
   - Voice input
   - Dark/light theme
   - Responsive sidebar
   - Custom confirmation dialogs
   - Local conversation history
   - PWA installation and updates
   - Share conversations
   - Keyboard shortcuts
   - Error handling and recovery
   ============================================================ */

"use strict";


/* ============================================================
   1. CONFIGURATION
   ============================================================ */

const CONFIG = {
    API_URL:
        "https://chataur-ai.mushtarcontracting.workers.dev",

    STORAGE_KEY: "chataur_conversations",
    ACTIVE_CHAT_KEY: "chataur_active_chat",
    THEME_KEY: "chataur_theme",

    SERVICE_WORKER: "./service-worker.js",

    MAX_MESSAGE_LENGTH: 12000,
    MAX_HISTORY: 20,

    MAX_FILES: 5,
    MAX_FILE_SIZE: 4 * 1024 * 1024,

    MAX_STORED_CHATS: 100,

    REQUEST_TIMEOUT: 120000,

    AUTO_TITLE_LENGTH: 42,

    SUPPORTED_IMAGES: [
        "image/png",
        "image/jpeg",
        "image/webp"
    ],

    SUPPORTED_TEXT: [
        "text/plain",
        "text/csv",
        "application/json"
    ]
};


/* ============================================================
   2. DOM HELPERS
   ============================================================ */

const $ = selector => document.querySelector(selector);

const $$ = selector =>
    Array.from(document.querySelectorAll(selector));

const elements = {
    sidebar: $("#sidebar"),
    overlay: $("#sidebarOverlay"),

    menuBtn: $("#menuBtn"),
    closeSidebar: $("#closeSidebar"),

    newChatBtn: $("#newChatBtn"),
    chatHistory: $("#chatHistory"),

    welcomeScreen: $("#welcomeScreen"),
    messagesContainer: $("#messagesContainer"),
    chatArea: $("#chatArea"),

    messageInput: $("#messageInput"),
    sendBtn: $("#sendBtn"),

    themeToggle: $("#themeToggle"),
    settingsThemeBtn: $("#settingsThemeBtn"),

    toolsBtn: $("#toolsBtn"),
    exploreToolsBtn: $("#exploreToolsBtn"),
    toolsModal: $("#toolsModal"),

    settingsBtn: $("#settingsBtn"),
    settingsModal: $("#settingsModal"),

    modelSelector: $("#modelSelector"),
    modelDropdown: $("#modelDropdown"),

    attachBtn: $("#attachBtn"),
    fileInput: $("#fileInput"),
    attachmentPreview: $("#attachmentPreview"),

    voiceBtn: $("#voiceBtn"),
    shareBtn: $("#shareBtn"),

    searchChatsBtn: $("#searchChatsBtn"),
    profileBtn: $("#profileBtn"),

    statusMessage: $("#statusMessage")
};


/* ============================================================
   3. APPLICATION STATE
   ============================================================ */

let conversations = loadConversations();

let activeChatId = safeStorageGet(
    CONFIG.ACTIVE_CHAT_KEY
);

let selectedFiles = [];

let isSending = false;

let abortController = null;

let recognition = null;

let deferredInstallPrompt = null;

let historyFilter = "";

let currentRequestId = 0;


/* ============================================================
   4. UTILITIES
   ============================================================ */

function generateId() {
    return (
        Date.now().toString(36) +
        Math.random().toString(36).slice(2, 11)
    );
}

function safeStorageGet(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function announce(message) {
    if (elements.statusMessage) {
        elements.statusMessage.textContent = message;
    }
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function getActiveChat() {
    return conversations.find(
        chat => chat.id === activeChatId
    ) || null;
}

function getMessage(chat, messageId) {
    return chat?.messages.find(
        message => message.id === messageId
    ) || null;
}

function formatDate(timestamp) {
    const date = new Date(timestamp);

    return date.toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short"
    });
}

function scrollToBottom() {
    requestAnimationFrame(() => {
        if (!elements.chatArea) return;

        elements.chatArea.scrollTo({
            top: elements.chatArea.scrollHeight,
            behavior: "smooth"
        });
    });
}

function iconButton(title, svg, className, callback) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = className;
    button.title = title;
    button.setAttribute("aria-label", title);

    button.innerHTML = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            ${svg}
        </svg>
    `;

    button.addEventListener("click", callback);

    return button;
}

function getChatTitle(message) {
    let title = String(message || "")
        .replace(/\s+/g, " ")
        .trim();

    title = title.replace(
        /^(please|can you|could you|hey|hi|hello|help me)\s+/i,
        ""
    );

    if (!title) return "New Chat";

    if (title.length > CONFIG.AUTO_TITLE_LENGTH) {
        title =
            title.slice(0, CONFIG.AUTO_TITLE_LENGTH)
                .trim() + "...";
    }

    return title;
}


/* ============================================================
   5. SAFE MARKDOWN RENDERER
   ============================================================ */

function renderMarkdown(input) {
    let text = String(input || "");

    const codeBlocks = [];

    // Protect code blocks before formatting.
    text = text.replace(
        /```([\w+-]*)\n?([\s\S]*?)```/g,
        (_, language, code) => {
            const index = codeBlocks.length;

            codeBlocks.push({
                language: language || "code",
                code
            });

            return `%%CODEBLOCK${index}%%`;
        }
    );

    text = escapeHTML(text);

    // Inline code.
    text = text.replace(
        /`([^`\n]+)`/g,
        "<code>$1</code>"
    );

    // Bold.
    text = text.replace(
        /\*\*(.*?)\*\*/g,
        "<strong>$1</strong>"
    );

    // Italic.
    text = text.replace(
        /\*(.*?)\*/g,
        "<em>$1</em>"
    );

    // Headings.
    text = text.replace(
        /^### (.*)$/gm,
        "<h4>$1</h4>"
    );

    text = text.replace(
        /^## (.*)$/gm,
        "<h3>$1</h3>"
    );

    text = text.replace(
        /^# (.*)$/gm,
        "<h2>$1</h2>"
    );

    // Horizontal rules.
    text = text.replace(
        /^---$/gm,
        "<hr>"
    );

    // Links: only allow safe HTTP(S) URLs.
    text = text.replace(
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
        (_, label, url) => {
            try {
                const parsed = new URL(url);

                if (!["http:", "https:"].includes(parsed.protocol)) {
                    return label;
                }

                return (
                    `<a href="${escapeHTML(parsed.href)}" ` +
                    `target="_blank" rel="noopener noreferrer">` +
                    `${label}</a>`
                );
            } catch {
                return label;
            }
        }
    );

    // Unordered lists.
    text = text.replace(
        /^(?:[-*]) (.+)$/gm,
        "<li>$1</li>"
    );

    text = text.replace(
        /(<li>.*?<\/li>\n?)+/gs,
        match => `<ul>${match}</ul>`
    );

    // Ordered lists.
    text = text.replace(
        /^\d+\.\s+(.+)$/gm,
        "<li>$1</li>"
    );

    // Paragraphs and line breaks.
    text = text
        .split(/\n{2,}/)
        .map(part => {
            const trimmed = part.trim();

            if (
                !trimmed ||
                /^%%CODEBLOCK\d+%%$/.test(trimmed) ||
                /^<(h[234]|ul|ol|hr)/.test(trimmed)
            ) {
                return trimmed;
            }

            return `<p>${trimmed.replace(/\n/g, "<br>")}</p>`;
        })
        .join("");

    // Restore protected code blocks.
    codeBlocks.forEach((block, index) => {
        const safeCode = escapeHTML(block.code);

        const html = `
            <div class="chataur-code-block">
                <div class="chataur-code-header">
                    <span>${escapeHTML(block.language)}</span>
                    <button
                        type="button"
                        class="code-copy-btn"
                        data-code-index="${index}">
                        Copy code
                    </button>
                </div>
                <pre><code>${safeCode}</code></pre>
            </div>
        `;

        text = text.replace(
            `%%CODEBLOCK${index}%%`,
            html
        );
    });

    return {
        html: text,
        codeBlocks
    };
}


/* ============================================================
   6. LOCAL STORAGE
   ============================================================ */

function loadConversations() {
    try {
        const raw = safeStorageGet(CONFIG.STORAGE_KEY);

        if (!raw) return [];

        const parsed = JSON.parse(raw);

        if (!Array.isArray(parsed)) return [];

        return parsed
            .filter(chat =>
                chat &&
                typeof chat.id === "string" &&
                Array.isArray(chat.messages)
            )
            .map(chat => ({
                ...chat,

                title: chat.title || "New Chat",

                messages: chat.messages
                    .filter(message =>
                        message &&
                        ["user", "assistant"].includes(message.role) &&
                        typeof message.content === "string"
                    )
                    .map(message => ({
                        ...message,
                        id: message.id || generateId(),
                        timestamp: message.timestamp || Date.now()
                    })),

                createdAt: chat.createdAt || Date.now(),
                updatedAt: chat.updatedAt || Date.now()
            }))
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, CONFIG.MAX_STORED_CHATS);

    } catch (error) {
        console.error("Chat storage loading failed:", error);
        return [];
    }
}

function saveConversations() {
    try {
        const data = JSON.stringify(
            conversations.slice(0, CONFIG.MAX_STORED_CHATS)
        );

        localStorage.setItem(CONFIG.STORAGE_KEY, data);

        return true;

    } catch (error) {
        console.error("Storage error:", error);

        announce(
            "Storage is full. Some conversation changes may not be saved."
        );

        return false;
    }
}

function saveActiveChat() {
    try {
        if (activeChatId) {
            localStorage.setItem(
                CONFIG.ACTIVE_CHAT_KEY,
                activeChatId
            );
        } else {
            localStorage.removeItem(CONFIG.ACTIVE_CHAT_KEY);
        }
    } catch {
        console.warn("Unable to save active conversation.");
    }
}


/* ============================================================
   7. CHAT MANAGEMENT
   ============================================================ */

function createChat() {
    if (isSending) {
        announce("Stop the current response before starting a new chat.");
        return;
    }

    const chat = {
        id: generateId(),
        title: "New Chat",
        customTitle: false,
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
    };

    conversations.unshift(chat);

    activeChatId = chat.id;

    saveConversations();
    saveActiveChat();

    renderHistory();
    renderChat();

    closeSidebar();

    elements.messageInput?.focus();

    announce("New conversation created.");
}

function getOrCreateChat() {
    let chat = getActiveChat();

    if (!chat) {
        chat = {
            id: generateId(),
            title: "New Chat",
            customTitle: false,
            messages: [],
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        conversations.unshift(chat);
        activeChatId = chat.id;

        saveActiveChat();
    }

    return chat;
}

function updateChatTitle(chat) {
    if (chat.customTitle) return;

    const firstUserMessage = chat.messages.find(
        message => message.role === "user"
    );

    if (!firstUserMessage) return;

    chat.title = getChatTitle(firstUserMessage.content);
}

function switchChat(id) {
    if (isSending) {
        announce("Please wait until the response finishes.");
        return;
    }

    const chat = conversations.find(
        item => item.id === id
    );

    if (!chat) return;

    activeChatId = id;

    saveActiveChat();

    renderHistory();
    renderChat();

    closeSidebar();
}

function renameChat(chat) {
    if (!chat) return;

    showEditor(
        "Rename conversation",
        "Enter a new conversation title.",
        chat.title,
        value => {
            chat.title = value;
            chat.customTitle = true;
            chat.updatedAt = Date.now();

            saveConversations();
            renderHistory();

            announce("Conversation renamed.");
        },
        "Save name"
    );
}

function deleteChat(id) {
    const chat = conversations.find(
        item => item.id === id
    );

    if (!chat) return;

    showConfirm(
        "Delete conversation?",
        `Delete "${chat.title}" from this browser?`,
        () => {
            conversations = conversations.filter(
                item => item.id !== id
            );

            if (activeChatId === id) {
                activeChatId =
                    conversations[0]?.id || null;
            }

            saveConversations();
            saveActiveChat();

            renderHistory();
            renderChat();

            announce("Conversation deleted.");
        }
    );
}


/* ============================================================
   8. CUSTOM DIALOG SYSTEM
   ============================================================ */

function createDialog() {
    let dialog = $("#chataurDialog");

    if (dialog) return dialog;

    dialog = document.createElement("div");

    dialog.id = "chataurDialog";
    dialog.className = "modal-backdrop";
    dialog.hidden = true;

    dialog.innerHTML = `
        <div
            class="modal-content chataur-dialog-content"
            role="dialog"
            aria-modal="true"
            aria-labelledby="chataurDialogTitle">

            <div class="modal-header">
                <div>
                    <h2 id="chataurDialogTitle"></h2>
                    <p id="chataurDialogDescription"></p>
                </div>

                <button
                    type="button"
                    class="icon-button"
                    id="chataurDialogClose"
                    aria-label="Close dialog">
                    <svg viewBox="0 0 24 24">
                        <path d="M18 6 6 18M6 6l12 12"/>
                    </svg>
                </button>
            </div>

            <textarea
                id="chataurDialogInput"
                rows="5"
                placeholder="Enter text...">
            </textarea>

            <div class="chataur-dialog-actions">
                <button
                    type="button"
                    id="chataurDialogCancel">
                    Cancel
                </button>

                <button
                    type="button"
                    id="chataurDialogConfirm">
                    Save
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(dialog);

    $("#chataurDialogClose").onclick = closeDialog;
    $("#chataurDialogCancel").onclick = closeDialog;

    dialog.addEventListener("click", event => {
        if (event.target === dialog) closeDialog();
    });

    return dialog;
}

function closeDialog() {
    const dialog = $("#chataurDialog");

    if (dialog) dialog.hidden = true;

    document.body.style.overflow =
        elements.sidebar?.classList.contains("open")
            ? "hidden"
            : "";
}

function showEditor(
    title,
    description,
    value,
    onSave,
    confirmLabel = "Save changes"
) {
    const dialog = createDialog();

    const input = $("#chataurDialogInput");

    $("#chataurDialogTitle").textContent = title;
    $("#chataurDialogDescription").textContent = description;

    input.hidden = false;
    input.value = value;

    const confirm = $("#chataurDialogConfirm");

    confirm.textContent = confirmLabel;

    confirm.onclick = () => {
        const result = input.value.trim();

        if (!result) {
            input.focus();
            return;
        }

        closeDialog();

        onSave(result);
    };

    dialog.hidden = false;

    document.body.style.overflow = "hidden";

    requestAnimationFrame(() => {
        input.focus();
        input.setSelectionRange(
            input.value.length,
            input.value.length
        );
    });
}

function showConfirm(title, description, onConfirm) {
    const dialog = createDialog();

    const input = $("#chataurDialogInput");

    input.hidden = true;

    $("#chataurDialogTitle").textContent = title;
    $("#chataurDialogDescription").textContent = description;

    const confirm = $("#chataurDialogConfirm");

    confirm.textContent = "Delete";

    confirm.onclick = () => {
        closeDialog();
        onConfirm();
    };

    dialog.hidden = false;

    document.body.style.overflow = "hidden";

    $("#chataurDialogCancel").focus();
}


/* ============================================================
   9. CHAT HISTORY
   ============================================================ */

function renderHistory(filter = historyFilter) {
    const container = elements.chatHistory;

    if (!container) return;

    historyFilter = filter;

    container.innerHTML = "";

    const normalized = filter.toLowerCase().trim();

    const chats = [...conversations]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .filter(chat => {
            if (!normalized) return true;

            return (
                chat.title.toLowerCase().includes(normalized) ||
                chat.messages.some(message =>
                    message.content.toLowerCase().includes(normalized)
                )
            );
        });

    if (!chats.length) {
        const empty = document.createElement("div");

        empty.className = "empty-history";

        empty.textContent = normalized
            ? "No matching conversations found."
            : "Your conversations will appear here.";

        container.appendChild(empty);

        return;
    }

    chats.forEach(chat => {
        const item = document.createElement("div");

        item.className =
            "history-item" +
            (chat.id === activeChatId ? " active" : "");

        item.dataset.id = chat.id;

        const title = document.createElement("span");

        title.className = "history-item-title";
        title.textContent = chat.title;
        title.title = chat.title;

        const actions = document.createElement("div");

        actions.className = "history-item-actions";

        const rename = iconButton(
            "Rename conversation",
            '<path d="m16 4 4 4L9 19H5v-4Z"/><path d="m14 6 4 4"/>',
            "history-action-btn",
            event => {
                event.stopPropagation();
                renameChat(chat);
            }
        );

        const remove = iconButton(
            "Delete conversation",
            '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/>',
            "history-action-btn",
            event => {
                event.stopPropagation();
                deleteChat(chat.id);
            }
        );

        actions.append(rename, remove);

        item.append(title, actions);

        item.addEventListener("click", () => {
            switchChat(chat.id);
        });

        container.appendChild(item);
    });
}


/* ============================================================
   10. CLIPBOARD
   ============================================================ */

async function copyText(text) {
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
        } else {
            const textarea = document.createElement("textarea");

            textarea.value = text;

            textarea.style.position = "fixed";
            textarea.style.opacity = "0";

            document.body.appendChild(textarea);

            textarea.select();

            const success = document.execCommand("copy");

            textarea.remove();

            if (!success) {
                throw new Error("Clipboard operation failed.");
            }
        }

        announce("Copied to clipboard.");

        return true;

    } catch (error) {
        console.error("Copy failed:", error);

        announce("Unable to copy. Please try again.");

        return false;
    }
}


/* ============================================================
   11. MESSAGE ACTIONS
   ============================================================ */

async function editMessage(messageId) {
    if (isSending) {
        announce("Please wait for the current response.");
        return;
    }

    const chat = getActiveChat();

    const message = getMessage(chat, messageId);

    if (!message || message.role !== "user") return;

    showEditor(
        "Edit your message",
        "Update your message. ChatAUR will generate a new response.",
        message.content,
        async updatedText => {
            const index = chat.messages.findIndex(
                item => item.id === messageId
            );

            if (index < 0) return;

            message.content = updatedText;
            message.edited = true;

            // Remove all dependent messages.
            chat.messages = chat.messages.slice(0, index + 1);

            chat.updatedAt = Date.now();

            updateChatTitle(chat);

            saveConversations();

            renderHistory();
            renderChat();

            await generateResponse(chat, index);
        }
    );
}

async function regenerateResponse(messageId) {
    if (isSending) {
        announce("Wait for the current response.");
        return;
    }

    const chat = getActiveChat();

    if (!chat) return;

    const index = chat.messages.findIndex(
        message => message.id === messageId
    );

    if (index < 0) return;

    const userIndex = chat.messages
        .slice(0, index)
        .findLastIndex
            ? chat.messages.slice(0, index).findLastIndex(
                message => message.role === "user"
            )
            : findLastUserIndex(chat.messages, index);

    if (userIndex < 0) return;

    chat.messages = chat.messages.slice(0, userIndex + 1);

    saveConversations();

    renderChat();

    await generateResponse(chat, userIndex);
}

function findLastUserIndex(messages, beforeIndex) {
    for (let i = beforeIndex - 1; i >= 0; i--) {
        if (messages[i].role === "user") return i;
    }

    return -1;
}


/* ============================================================
   12. MESSAGE RENDERING
   ============================================================ */

function renderImage(imageData, alt = "ChatAUR generated image") {
    if (
        typeof imageData !== "string" ||
        !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(imageData)
    ) {
        return null;
    }

    const wrapper = document.createElement("div");

    wrapper.className = "chataur-image-wrapper";

    const image = document.createElement("img");

    image.src = imageData;
    image.alt = alt;
    image.loading = "lazy";

    wrapper.appendChild(image);

    const controls = document.createElement("div");

    controls.className = "chataur-image-actions";

    const download = document.createElement("a");

    download.href = imageData;
    download.download = "chataur-generated-image.png";
    download.textContent = "Download image";

    controls.appendChild(download);

    wrapper.appendChild(controls);

    return wrapper;
}

function renderMessage(message) {
    const wrapper = document.createElement("article");

    wrapper.className = `message ${message.role}`;
    wrapper.dataset.messageId = message.id;

    const content = document.createElement("div");

    content.className = "message-content";

    if (message.role === "assistant") {
        const rendered = renderMarkdown(message.content);

        content.innerHTML = rendered.html;

        rendered.codeBlocks.forEach((block, index) => {
            const button = content.querySelector(
                `[data-code-index="${index}"]`
            );

            button?.addEventListener("click", () => {
                copyText(block.code);
            });
        });

    } else {
        const paragraph = document.createElement("p");

        paragraph.textContent = message.content;

        content.appendChild(paragraph);
    }

    wrapper.appendChild(content);

    // Generated images.
    if (message.image) {
        const image = renderImage(message.image);

        if (image) wrapper.appendChild(image);
    }

    // Uploaded image thumbnails retained in the chat.
    if (Array.isArray(message.attachments)) {
        message.attachments.forEach(attachment => {
            if (attachment.preview) {
                const image = renderImage(
                    attachment.preview,
                    attachment.name || "Uploaded image"
                );

                if (image) wrapper.appendChild(image);
            } else {
                const fileLabel = document.createElement("div");

                fileLabel.className = "chataur-file-label";
                fileLabel.textContent = attachment.name;

                wrapper.appendChild(fileLabel);
            }
        });
    }

    if (message.edited) {
        const editedLabel = document.createElement("span");

        editedLabel.className = "message-edited-label";
        editedLabel.textContent = "Edited";

        wrapper.appendChild(editedLabel);
    }

    const actions = document.createElement("div");

    actions.className = "message-actions";

    if (message.role === "user") {
        actions.append(
            iconButton(
                "Edit message",
                '<path d="m16 4 4 4L9 19H5v-4Z"/><path d="m14 6 4 4"/>',
                "message-action-btn",
                () => editMessage(message.id)
            ),

            iconButton(
                "Copy message",
                '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
                "message-action-btn",
                () => copyText(message.content)
            )
        );
    }

    if (message.role === "assistant") {
        actions.append(
            iconButton(
                "Copy response",
                '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
                "message-action-btn",
                () => copyText(message.content)
            ),

            iconButton(
                "Regenerate response",
                '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.5-2L20 12M4 12l2.9 5a7 7 0 0 0 11.5-2"/>',
                "message-action-btn",
                () => regenerateResponse(message.id)
            )
        );
    }

    wrapper.appendChild(actions);

    elements.messagesContainer.appendChild(wrapper);
}


/* ============================================================
   13. CHAT RENDERING
   ============================================================ */

function renderChat() {
    const chat = getActiveChat();

    elements.messagesContainer.innerHTML = "";

    if (!chat || !chat.messages.length) {
        elements.welcomeScreen.hidden = false;
        elements.messagesContainer.hidden = true;

        return;
    }

    elements.welcomeScreen.hidden = true;
    elements.messagesContainer.hidden = false;

    chat.messages.forEach(renderMessage);

    scrollToBottom();
}


/* ============================================================
   14. TYPING INDICATOR
   ============================================================ */

function showTyping() {
    removeTyping();

    const indicator = document.createElement("div");

    indicator.id = "typingIndicator";
    indicator.className = "message assistant";

    indicator.innerHTML = `
        <div class="typing-indicator">
            <span></span>
            <span></span>
            <span></span>
        </div>
    `;

    elements.messagesContainer.appendChild(indicator);

    scrollToBottom();
}

function removeTyping() {
    $("#typingIndicator")?.remove();
}


/* ============================================================
   15. COMPOSER
   ============================================================ */

function updateSendButton() {
    if (!elements.sendBtn) return;

    const hasText =
        elements.messageInput.value.trim().length > 0;

    const hasFiles = selectedFiles.length > 0;

    elements.sendBtn.disabled =
        (!hasText && !hasFiles) || isSending;

    elements.sendBtn.title = isSending
        ? "Generation in progress"
        : "Send message";
}

function autoResizeTextarea() {
    const textarea = elements.messageInput;

    if (!textarea) return;

    textarea.style.height = "auto";

    textarea.style.height =
        Math.min(textarea.scrollHeight, 200) + "px";
}


/* ============================================================
   16. FILE HANDLING
   ============================================================ */

function handleFiles(files) {
    for (const file of Array.from(files)) {
        if (selectedFiles.length >= CONFIG.MAX_FILES) {
            announce("Maximum 5 attachments allowed.");
            break;
        }

        if (file.size > CONFIG.MAX_FILE_SIZE) {
            announce(`${file.name} is larger than 4 MB.`);
            continue;
        }

        const allowed =
            CONFIG.SUPPORTED_IMAGES.includes(file.type) ||
            CONFIG.SUPPORTED_TEXT.includes(file.type) ||
            /\.(txt|csv|json|md)$/i.test(file.name);

        if (!allowed) {
            announce(
                `${file.name}: This file type is not supported yet.`
            );
            continue;
        }

        const duplicate = selectedFiles.some(item =>
            item.name === file.name &&
            item.size === file.size
        );

        if (!duplicate) {
            selectedFiles.push(file);
        }
    }

    renderAttachments();
    updateSendButton();

    if (selectedFiles.length) {
        announce("Attachments ready.");
    }
}

function renderAttachments() {
    const container = elements.attachmentPreview;

    container.innerHTML = "";

    container.hidden = selectedFiles.length === 0;

    selectedFiles.forEach((file, index) => {
        const item = document.createElement("div");

        item.className = "attachment-item";

        const name = document.createElement("span");

        name.textContent = file.name;

        const remove = document.createElement("button");

        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Remove ${file.name}`);

        remove.addEventListener("click", () => {
            selectedFiles.splice(index, 1);

            renderAttachments();
            updateSendButton();
        });

        item.append(name, remove);

        container.appendChild(item);
    });
}

function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);

        reader.onerror = () => {
            reject(new Error(`Could not read ${file.name}.`));
        };

        reader.readAsDataURL(file);
    });
}

async function prepareAttachments() {
    const result = {
        images: [],
        text: [],
        metadata: []
    };

    for (const file of selectedFiles) {
        result.metadata.push({
            name: file.name,
            type: file.type,
            size: file.size
        });

        if (CONFIG.SUPPORTED_IMAGES.includes(file.type)) {
            const data = await fileToDataURL(file);

            result.images.push(data);

            continue;
        }

        if (
            CONFIG.SUPPORTED_TEXT.includes(file.type) ||
            /\.(txt|csv|json|md)$/i.test(file.name)
        ) {
            const content = await file.text();

            result.text.push(
                `FILE: ${file.name}\n${content.slice(0, 12000)}`
            );
        }
    }

    return result;
}


/* ============================================================
   17. API REQUEST
   ============================================================ */

async function requestAI(message, chat, signal, attachments) {
    const history = chat.messages
        .slice(0, -1)
        .slice(-CONFIG.MAX_HISTORY)
        .filter(item => ["user", "assistant"].includes(item.role))
        .map(item => ({
            role: item.role,
            content: item.content.slice(0, 5000)
        }));

    let finalMessage = message;

    if (attachments.text.length) {
        finalMessage +=
            "\n\nAttached file contents:\n\n" +
            attachments.text.join("\n\n");
    }

    const response = await fetch(
        `${CONFIG.API_URL}/api/chat`,
        {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            signal,

            body: JSON.stringify({
                message: finalMessage,
                history,
                conversationId: chat.id,
                images: attachments.images,
                autoImage: true
            })
        }
    );

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("The AI server returned an invalid response.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(
            data.error ||
            `ChatAUR server error (${response.status}).`
        );
    }

    if (
        data.type === "image" ||
        data.image ||
        data.imageData
    ) {
        return {
            type: "image",
            reply: data.reply || "Your image has been generated.",
            image: data.image || data.imageData
        };
    }

    if (typeof data.reply !== "string" || !data.reply.trim()) {
        throw new Error("The AI returned an empty response.");
    }

    return {
        type: "text",
        reply: data.reply
    };
}


/* ============================================================
   18. AI GENERATION
   ============================================================ */

async function generateResponse(chat, userIndex) {
    if (isSending) return;

    const userMessage = chat.messages[userIndex];

    if (!userMessage || userMessage.role !== "user") return;

    isSending = true;

    currentRequestId++;

    const requestId = currentRequestId;

    abortController = new AbortController();

    const timeout = setTimeout(() => {
        abortController?.abort();
    }, CONFIG.REQUEST_TIMEOUT);

    updateSendButton();

    showTyping();

    try {
        const attachments = userMessage.pendingAttachments
            ? userMessage.pendingAttachments
            : { images: [], text: [], metadata: [] };

        const result = await requestAI(
            userMessage.content,
            chat,
            abortController.signal,
            attachments
        );

        if (requestId !== currentRequestId) return;

        const assistantMessage = {
            id: generateId(),
            role: "assistant",
            content: result.reply,
            timestamp: Date.now()
        };

        if (result.type === "image") {
            assistantMessage.image = result.image;
        }

        chat.messages.splice(
            userIndex + 1,
            0,
            assistantMessage
        );

        chat.updatedAt = Date.now();

        updateChatTitle(chat);

        saveConversations();

        renderHistory();
        renderChat();

        announce(
            result.type === "image"
                ? "Image generated successfully."
                : "Response generated."
        );

    } catch (error) {
        if (requestId !== currentRequestId) return;

        if (error.name === "AbortError") {
            announce("Generation stopped or timed out.");
        } else {
            console.error("ChatAUR request failed:", error);

            const errorMessage = {
                id: generateId(),
                role: "assistant",
                content:
                    "I couldn't complete your request.\n\n" +
                    error.message +
                    "\n\nPlease try again.",
                timestamp: Date.now(),
                isError: true
            };

            chat.messages.splice(
                userIndex + 1,
                0,
                errorMessage
            );

            saveConversations();

            renderChat();

            announce("Request failed.");
        }

    } finally {
        clearTimeout(timeout);

        removeTyping();

        if (requestId === currentRequestId) {
            isSending = false;
            abortController = null;

            updateSendButton();
        }
    }
}


/* ============================================================
   19. SEND MESSAGE
   ============================================================ */

async function sendMessage(prefilledMessage = null) {
    if (isSending) return;

    const message = (
        prefilledMessage ??
        elements.messageInput.value
    ).trim();

    if (!message && !selectedFiles.length) return;

    if (message.length > CONFIG.MAX_MESSAGE_LENGTH) {
        announce("Message is too long.");
        return;
    }

    const chat = getOrCreateChat();

    const pendingFiles = [...selectedFiles];

    let attachments;

    try {
        attachments = await prepareAttachments();
    } catch (error) {
        announce(error.message);
        return;
    }

    const attachmentLabels = attachments.metadata.map(file => ({
        name: file.name,
        preview: null
    }));

    // Show uploaded images in the current message.
    for (let i = 0; i < pendingFiles.length; i++) {
        const file = pendingFiles[i];

        if (CONFIG.SUPPORTED_IMAGES.includes(file.type)) {
            try {
                attachmentLabels[i].preview = await fileToDataURL(file);
            } catch {
                attachmentLabels[i].preview = null;
            }
        }
    }

    const userMessage = {
        id: generateId(),
        role: "user",
        content: message || "Please analyze my attached file.",
        timestamp: Date.now(),
        attachments: attachmentLabels,
        pendingAttachments: attachments
    };

    chat.messages.push(userMessage);

    chat.updatedAt = Date.now();

    updateChatTitle(chat);

    saveConversations();

    elements.messageInput.value = "";

    selectedFiles = [];

    renderAttachments();

    autoResizeTextarea();

    renderHistory();
    renderChat();

    const userIndex = chat.messages.length - 1;

    await generateResponse(chat, userIndex);
}


/* ============================================================
   20. STOP GENERATION
   ============================================================ */

function stopGeneration() {
    if (!isSending || !abortController) return;

    currentRequestId++;

    abortController.abort();

    abortController = null;

    isSending = false;

    removeTyping();

    updateSendButton();

    announce("Generation stopped.");
}


/* ============================================================
   21. THEME
   ============================================================ */

function applyTheme(theme) {
    const dark = theme === "dark";

    document.body.classList.toggle("dark-theme", dark);

    try {
        localStorage.setItem(CONFIG.THEME_KEY, theme);
    } catch {}

    $("meta[name='theme-color']")?.setAttribute(
        "content",
        dark ? "#171719" : "#ffffff"
    );

    if (elements.themeToggle) {
        elements.themeToggle.title = dark
            ? "Switch to light theme"
            : "Switch to dark theme";
    }
}

function toggleTheme() {
    const dark = document.body.classList.contains("dark-theme");

    applyTheme(dark ? "light" : "dark");
}

function initializeTheme() {
    applyTheme(
        safeStorageGet(CONFIG.THEME_KEY) || "light"
    );
}


/* ============================================================
   22. MOBILE SIDEBAR
   ============================================================ */

function openSidebar() {
    elements.sidebar?.classList.add("open");
    elements.overlay?.classList.add("active");

    document.body.style.overflow = "hidden";
}

function closeSidebar() {
    elements.sidebar?.classList.remove("open");
    elements.overlay?.classList.remove("active");

    document.body.style.overflow = "";
}


/* ============================================================
   23. MODALS
   ============================================================ */

function openModal(modal) {
    if (!modal) return;

    modal.hidden = false;

    document.body.style.overflow = "hidden";
}

function closeModal(modal) {
    if (!modal) return;

    modal.hidden = true;

    if (!elements.sidebar?.classList.contains("open")) {
        document.body.style.overflow = "";
    }
}

function closeAllModals() {
    $$(".modal-backdrop").forEach(closeModal);

    elements.modelDropdown?.classList.remove("open");
}


/* ============================================================
   24. VOICE INPUT
   ============================================================ */

function initializeVoice() {
    if (!elements.voiceBtn) return;

    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        elements.voiceBtn.addEventListener("click", () => {
            announce("Voice input is not supported in this browser.");
        });

        return;
    }

    recognition = new SpeechRecognition();

    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onstart = () => {
        elements.voiceBtn.classList.add("recording");
        announce("Listening...");
    };

    recognition.onresult = event => {
        const transcript =
            event.results[0][0].transcript;

        elements.messageInput.value +=
            (elements.messageInput.value ? " " : "") +
            transcript;

        autoResizeTextarea();
        updateSendButton();
    };

    recognition.onerror = () => {
        announce("Voice recognition failed.");
    };

    recognition.onend = () => {
        elements.voiceBtn.classList.remove("recording");
    };

    elements.voiceBtn.addEventListener("click", () => {
        try {
            recognition.start();
        } catch {
            announce("Voice input is already active.");
        }
    });
}


/* ============================================================
   25. SEARCH CONVERSATIONS
   ============================================================ */

function searchChats() {
    showEditor(
        "Search conversations",
        "Enter a word or phrase to find a conversation.",
        historyFilter,
        query => {
            renderHistory(query);
        },
        "Search"
    );
}


/* ============================================================
   26. SHARE CONVERSATION
   ============================================================ */

async function shareChat() {
    const chat = getActiveChat();

    if (!chat || !chat.messages.length) {
        announce("There is no conversation to share.");
        return;
    }

    const content = chat.messages.map(message => {
        const label = message.role === "user"
            ? "You"
            : "ChatAUR";

        return `${label}: ${message.content}`;
    }).join("\n\n");

    try {
        if (navigator.share) {
            await navigator.share({
                title: chat.title,
                text: content
            });
        } else {
            await copyText(content);
        }
    } catch (error) {
        if (error.name !== "AbortError") {
            announce("Unable to share conversation.");
        }
    }
}


/* ============================================================
   27. PWA INSTALLATION
   ============================================================ */

window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();

    deferredInstallPrompt = event;

    announce("ChatAUR is ready to install.");
});

async function installChatAUR() {
    if (!deferredInstallPrompt) {
        announce(
            "Open the browser menu and select Install ChatAUR."
        );

        return;
    }

    try {
        await deferredInstallPrompt.prompt();

        const choice = await deferredInstallPrompt.userChoice;

        deferredInstallPrompt = null;

        announce(
            choice.outcome === "accepted"
                ? "ChatAUR installation accepted."
                : "Installation cancelled."
        );

    } catch {
        announce("Installation is unavailable right now.");
    }
}

window.addEventListener("appinstalled", () => {
    announce("ChatAUR installed successfully.");
});


/* ============================================================
   28. SERVICE WORKER
   ============================================================ */

async function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;

    if (
        location.protocol !== "https:" &&
        location.hostname !== "localhost"
    ) {
        return;
    }

    try {
        const registration =
            await navigator.serviceWorker.register(
                CONFIG.SERVICE_WORKER
            );

        console.log(
            "ChatAUR PWA registered:",
            registration.scope
        );

        registration.update().catch(() => {});

        registration.addEventListener("updatefound", () => {
            const worker = registration.installing;

            if (!worker) return;

            worker.addEventListener("statechange", () => {
                if (
                    worker.state === "installed" &&
                    navigator.serviceWorker.controller
                ) {
                    announce("A new ChatAUR update is available.");
                }
            });
        });

    } catch (error) {
        console.error("Service worker registration failed:", error);
    }
}


/* ============================================================
   29. KEYBOARD SHORTCUTS
   ============================================================ */

document.addEventListener("keydown", event => {
    const modifier = event.ctrlKey || event.metaKey;

    const key = event.key.toLowerCase();

    if (modifier && key === "k") {
        event.preventDefault();
        createChat();
        return;
    }

    if (modifier && event.shiftKey && key === "o") {
        event.preventDefault();
        createChat();
        return;
    }

    if (modifier && key === "enter") {
        event.preventDefault();

        if (isSending) {
            stopGeneration();
        } else {
            sendMessage();
        }

        return;
    }

    if (event.key === "Escape") {
        closeAllModals();
        closeSidebar();
    }
});


/* ============================================================
   30. EVENT LISTENERS
   ============================================================ */

elements.newChatBtn?.addEventListener(
    "click",
    createChat
);

elements.sendBtn?.addEventListener(
    "click",
    () => sendMessage()
);

elements.messageInput?.addEventListener("input", () => {
    autoResizeTextarea();
    updateSendButton();
});

elements.messageInput?.addEventListener("keydown", event => {
    if (
        event.key === "Enter" &&
        !event.shiftKey &&
        !event.isComposing
    ) {
        event.preventDefault();
        sendMessage();
    }
});

elements.menuBtn?.addEventListener(
    "click",
    openSidebar
);

elements.closeSidebar?.addEventListener(
    "click",
    closeSidebar
);

elements.overlay?.addEventListener(
    "click",
    closeSidebar
);

elements.themeToggle?.addEventListener(
    "click",
    toggleTheme
);

elements.settingsThemeBtn?.addEventListener(
    "click",
    toggleTheme
);

elements.toolsBtn?.addEventListener("click", () => {
    openModal(elements.toolsModal);
});

elements.exploreToolsBtn?.addEventListener("click", () => {
    openModal(elements.toolsModal);
});

elements.settingsBtn?.addEventListener("click", () => {
    openModal(elements.settingsModal);
});

elements.searchChatsBtn?.addEventListener(
    "click",
    searchChats
);

elements.shareBtn?.addEventListener(
    "click",
    shareChat
);

elements.attachBtn?.addEventListener("click", () => {
    elements.fileInput?.click();
});

elements.fileInput?.addEventListener("change", event => {
    handleFiles(event.target.files);

    event.target.value = "";
});

elements.modelSelector?.addEventListener("click", () => {
    elements.modelDropdown?.classList.toggle("open");
});

document.addEventListener("click", event => {
    if (
        elements.modelSelector &&
        elements.modelDropdown &&
        !elements.modelSelector.contains(event.target) &&
        !elements.modelDropdown.contains(event.target)
    ) {
        elements.modelDropdown.classList.remove("open");
    }
});

$$("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
        closeModal(
            $("#" + button.dataset.close)
        );
    });
});

$$(".modal-backdrop").forEach(modal => {
    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeModal(modal);
        }
    });
});

$$("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
        closeAllModals();

        elements.messageInput.value =
            button.dataset.prompt;

        updateSendButton();
        autoResizeTextarea();

        elements.messageInput.focus();
    });
});

elements.profileBtn?.addEventListener("click", () => {
    announce(
        "Account management will be available after authentication integration."
    );
});


/* ============================================================
   31. OPTIONAL STOP BUTTON
   ============================================================ */

// Existing HTML does not include a stop button.
// This adds a small stop control without changing index.html.

function createStopButton() {
    const toolbar = $(".composer-actions");

    if (!toolbar || $("#chataurStopBtn")) return;

    const button = document.createElement("button");

    button.type = "button";
    button.id = "chataurStopBtn";
    button.className = "icon-button";
    button.title = "Stop generation";
    button.setAttribute("aria-label", "Stop generation");
    button.hidden = true;

    button.innerHTML = `
        <svg viewBox="0 0 24 24">
            <rect x="6" y="6" width="12" height="12" rx="2"/>
        </svg>
    `;

    button.addEventListener("click", stopGeneration);

    toolbar.insertBefore(
        button,
        elements.sendBtn
    );
}

function updateStopButton() {
    const button = $("#chataurStopBtn");

    if (button) {
        button.hidden = !isSending;
    }
}

// Keep stop control in sync.
const originalUpdateSendButton = updateSendButton;

updateSendButton = function() {
    originalUpdateSendButton();
    updateStopButton();
};


/* ============================================================
   32. EXTRA INTERFACE STYLES
   ============================================================ */

function injectInterfaceStyles() {
    if ($("#chataur-extra-styles")) return;

    const style = document.createElement("style");

    style.id = "chataur-extra-styles";

    style.textContent = `
        .message-actions {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 5px;
            opacity: 1;
        }

        .message-action-btn {
            width: 32px;
            height: 32px;
            display: grid;
            place-items: center;
            border-radius: 8px;
            color: var(--text-secondary);
            transition: .2s;
        }

        .message-action-btn:hover {
            background: var(--surface-hover);
            color: var(--accent);
        }

        .message-action-btn svg,
        .history-action-btn svg {
            width: 16px;
            height: 16px;
        }

        .history-item {
            position: relative;
            min-width: 0;
        }

        .history-item-actions {
            display: flex;
            gap: 2px;
            opacity: 0;
            transition: opacity .2s;
        }

        .history-item:hover .history-item-actions,
        .history-item.active .history-item-actions,
        .history-item:focus-within .history-item-actions {
            opacity: 1;
        }

        .history-action-btn {
            width: 27px;
            height: 27px;
            display: grid;
            place-items: center;
            flex-shrink: 0;
            color: var(--text-secondary);
            border-radius: 6px;
        }

        .history-action-btn:hover {
            background: var(--surface-hover);
            color: var(--accent);
        }

        .message-edited-label {
            font-size: 10px;
            color: var(--text-secondary);
        }

        .chataur-dialog-content textarea {
            width: 100%;
            min-height: 110px;
            padding: 12px;
            resize: vertical;
            border: 1px solid var(--border);
            border-radius: 10px;
            background: var(--bg);
            color: var(--text);
            font: inherit;
            outline: none;
        }

        .chataur-dialog-content textarea:focus {
            border-color: var(--accent);
        }

        .chataur-dialog-actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 18px;
        }

        .chataur-dialog-actions button {
            padding: 10px 17px;
            border-radius: 9px;
            background: var(--surface-hover);
        }

        .chataur-dialog-actions button:last-child {
            background: var(--accent);
            color: white;
        }

        .chataur-image-wrapper {
            width: min(100%, 560px);
            margin: 12px 0;
            overflow: hidden;
            border: 1px solid var(--border);
            border-radius: 13px;
            background: var(--surface);
        }

        .chataur-image-wrapper img {
            display: block;
            width: 100%;
            height: auto;
            object-fit: contain;
        }

        .chataur-image-actions {
            padding: 11px 13px;
            border-top: 1px solid var(--border);
        }

        .chataur-image-actions a {
            color: var(--accent);
            font-size: 12px;
            font-weight: 700;
            text-decoration: none;
        }

        .chataur-file-label {
            display: inline-flex;
            padding: 10px 13px;
            margin: 6px 0;
            border: 1px solid var(--border);
            border-radius: 9px;
            background: var(--surface);
            font-size: 12px;
        }

        .chataur-code-block {
            width: 100%;
            margin: 13px 0;
            overflow: hidden;
            border: 1px solid var(--border);
            border-radius: 11px;
            background: var(--sidebar);
        }

        .chataur-code-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 9px 13px;
            border-bottom: 1px solid var(--border);
            font-size: 11px;
            color: var(--text-secondary);
        }

        .chataur-code-header button {
            padding: 5px 9px;
            border-radius: 6px;
            background: var(--surface-hover);
            font-size: 11px;
        }

        .chataur-code-block pre {
            margin: 0;
            padding: 14px;
            overflow-x: auto;
            white-space: pre;
        }

        .chataur-code-block code {
            font-family: Consolas, monospace;
            font-size: 12px;
            line-height: 1.7;
        }

        .message-content h2,
        .message-content h3,
        .message-content h4 {
            margin: 15px 0 9px;
        }

        .message-content ul {
            padding-left: 22px;
            margin: 10px 0;
        }

        .message-content a {
            color: var(--accent);
            text-decoration: underline;
            overflow-wrap: anywhere;
        }

        .message-content blockquote {
            border-left: 3px solid var(--accent);
            padding-left: 13px;
            margin: 12px 0;
        }

        .message-content hr {
            border: 0;
            border-top: 1px solid var(--border);
            margin: 15px 0;
        }

        #chataurStopBtn {
            color: #d45b5b;
        }

        #chataurStopBtn:hover {
            background: rgba(220,70,70,.1);
        }

        #chataurStopBtn[hidden] {
            display: none !important;
        }

        @media(max-width: 600px) {
            .history-item-actions {
                opacity: 1;
            }

            .message-actions {
                opacity: 1;
            }

            .chataur-image-wrapper {
                width: 100%;
            }
        }
    `;

    document.head.appendChild(style);
}


/* ============================================================
   33. INITIALIZE APPLICATION
   ============================================================ */

function initializeApp() {
    injectInterfaceStyles();

    createStopButton();

    initializeTheme();

    initializeVoice();

    const validActiveChat = conversations.some(
        chat => chat.id === activeChatId
    );

    if (!validActiveChat) {
        activeChatId = conversations[0]?.id || null;
    }

    saveActiveChat();

    renderHistory();

    renderChat();

    renderAttachments();

    autoResizeTextarea();

    updateSendButton();

    registerServiceWorker();

    console.log(
        "%cChatAUR",
        "font-size:26px;font-weight:800;color:#7057d9;"
    );

    console.log(
        "ChatAUR Professional Workspace initialized."
    );
}

initializeApp();


/* ============================================================
   END OF CHATAUR SCRIPT
   ============================================================ */
