
/* =========================================================
   ChatAUR — PREMIUM AI WORKSPACE
   Complete Frontend Application
   Version 4.0.0
   ========================================================= */

"use strict";

/* =========================================================
   CONFIGURATION
   ========================================================= */

const CONFIG = {
    API_BASE: "https://chataur-ai.mushtarcontracting.workers.dev",

    STORAGE_KEY: "chataur_conversations",
    ACTIVE_CHAT_KEY: "chataur_active_chat",
    THEME_KEY: "chataur_theme",

    MAX_MESSAGE_LENGTH: 12000,
    MAX_HISTORY: 20,

    MAX_FILES: 2,
    MAX_FILE_SIZE: 4 * 1024 * 1024,

    SERVICE_WORKER: "./service-worker.js",

    AUTO_IMAGE: true
};

/* =========================================================
   DOM
   ========================================================= */

const $ = selector => document.querySelector(selector);

const elements = {
    sidebar: $("#sidebar"),
    overlay: $("#sidebarOverlay"),
    menuBtn: $("#menuBtn"),
    closeSidebar: $("#closeSidebar"),

    newChatBtn: $("#newChatBtn"),
    chatHistory: $("#chatHistory"),
    emptyHistory: $("#emptyHistory"),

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

/* =========================================================
   STATE
   ========================================================= */

function safeGet(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function safeSet(key, value) {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch (error) {
        console.error("Storage error:", error);
        announce("Storage is full. Some changes may not be saved.");
        return false;
    }
}

function generateId() {
    return (
        Date.now().toString(36) +
        Math.random().toString(36).slice(2, 10)
    );
}

function loadConversations() {
    try {
        const data = JSON.parse(
            safeGet(CONFIG.STORAGE_KEY) || "[]"
        );

        if (!Array.isArray(data)) return [];

        return data
            .filter(chat =>
                chat &&
                typeof chat.id === "string" &&
                Array.isArray(chat.messages)
            )
            .map(chat => ({
                ...chat,
                title: chat.title || "New Chat",
                messages: chat.messages.filter(message =>
                    message &&
                    ["user", "assistant"].includes(message.role) &&
                    typeof message.content === "string"
                )
            }));

    } catch {
        return [];
    }
}

let conversations = loadConversations();

let activeChatId = safeGet(CONFIG.ACTIVE_CHAT_KEY);

let selectedFiles = [];

let isSending = false;

let abortController = null;

let recognition = null;

let searchFilter = "";

/* =========================================================
   UTILITIES
   ========================================================= */

function announce(message) {
    if (elements.statusMessage) {
        elements.statusMessage.textContent = message;
    }
}

function getActiveChat() {
    return conversations.find(
        chat => chat.id === activeChatId
    );
}

function getMessage(chat, id) {
    return chat?.messages.find(
        message => message.id === id
    );
}

function saveConversations() {
    return safeSet(
        CONFIG.STORAGE_KEY,
        JSON.stringify(conversations)
    );
}

function saveActiveChat() {
    if (activeChatId) {
        safeSet(CONFIG.ACTIVE_CHAT_KEY, activeChatId);
    } else {
        try {
            localStorage.removeItem(CONFIG.ACTIVE_CHAT_KEY);
        } catch {}
    }
}

function scrollToBottom() {
    requestAnimationFrame(() => {
        if (elements.chatArea) {
            elements.chatArea.scrollTop =
                elements.chatArea.scrollHeight;
        }
    });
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

function createButton(title, icon, className, callback) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = className;
    button.title = title;
    button.setAttribute("aria-label", title);

    button.innerHTML = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            ${icon}
        </svg>
    `;

    button.addEventListener("click", callback);

    return button;
}

/* =========================================================
   ICONS
   ========================================================= */

const ICONS = {
    edit: '<path d="m16 4 4 4L9 19H5v-4Z"/><path d="m14 6 4 4"/>',

    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',

    delete: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/>',

    regenerate: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.5-2L20 12M4 12l2.9 5a7 7 0 0 0 11.5-2"/>',

    like: '<path d="M7 10v12H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3Z"/><path d="M7 10 12 2a3 3 0 0 1 2 3v5h5a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 2H7"/>',

    dislike: '<path d="M7 14V2H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3Z"/><path d="M7 14 12 22a3 3 0 0 0 2-3v-5h5a2 2 0 0 0 2-2l-2-8a2 2 0 0 0-2-2H7"/>'
};

/* =========================================================
   CUSTOM DIALOGS
   ========================================================= */

function createDialog() {
    let dialog = $("#chataurDialog");

    if (dialog) return dialog;

    dialog = document.createElement("div");

    dialog.id = "chataurDialog";
    dialog.className = "modal-backdrop";
    dialog.hidden = true;

    dialog.innerHTML = `
        <div class="modal-content"
             role="dialog"
             aria-modal="true"
             aria-labelledby="chataurDialogTitle">

            <div class="modal-header">
                <div>
                    <h2 id="chataurDialogTitle"></h2>
                    <p id="chataurDialogDescription"></p>
                </div>

                <button class="icon-button"
                        id="chataurDialogClose"
                        aria-label="Close">
                    ✕
                </button>
            </div>

            <textarea id="chataurDialogInput"
                      rows="5"></textarea>

            <div class="edit-dialog-actions">
                <button class="edit-cancel"
                        id="chataurDialogCancel">
                    Cancel
                </button>

                <button class="edit-save"
                        id="chataurDialogConfirm">
                    Save changes
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(dialog);

    $("#chataurDialogClose").addEventListener(
        "click", closeDialog
    );

    $("#chataurDialogCancel").addEventListener(
        "click", closeDialog
    );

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

function showEditor(title, description, value, onSave) {
    const dialog = createDialog();

    const input = $("#chataurDialogInput");

    input.hidden = false;
    input.value = value;
    input.placeholder = "Enter text...";

    $("#chataurDialogTitle").textContent = title;

    $("#chataurDialogDescription").textContent =
        description;

    const confirm = $("#chataurDialogConfirm");

    confirm.textContent = "Save changes";

    confirm.onclick = async () => {
        const result = input.value.trim();

        if (!result) {
            input.focus();
            return;
        }

        closeDialog();

        await onSave(result);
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

    $("#chataurDialogDescription").textContent =
        description;

    const confirm = $("#chataurDialogConfirm");

    confirm.textContent = "Delete";

    confirm.onclick = () => {
        closeDialog();
        onConfirm();
    };

    dialog.hidden = false;
    document.body.style.overflow = "hidden";
}

/* =========================================================
   CHAT MANAGEMENT
   ========================================================= */

function createChat() {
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
        const newChat = {
            id: generateId(),
            title: "New Chat",
            customTitle: false,
            messages: [],
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        conversations.unshift(newChat);

        activeChatId = newChat.id;

        saveActiveChat();

        chat = newChat;
    }

    return chat;
}

function updateChatTitle(chat) {
    if (chat.customTitle) return;

    const firstMessage = chat.messages.find(
        item => item.role === "user"
    );

    if (!firstMessage) return;

    let title = firstMessage.content
        .replace(/\s+/g, " ")
        .trim();

    title = title.replace(
        /^(please|can you|could you|hey|hi)\s+/i,
        ""
    );

    chat.title = title.length > 42
        ? title.slice(0, 42).trim() + "..."
        : title;
}

function switchChat(id) {
    if (isSending) {
        announce("Wait until the current response finishes.");
        return;
    }

    if (!conversations.some(chat => chat.id === id)) {
        return;
    }

    activeChatId = id;

    saveActiveChat();

    renderHistory();
    renderChat();

    closeSidebar();
}

function renameChat(chat) {
    showEditor(
        "Rename conversation",
        "Give this conversation a meaningful title.",
        chat.title,
        value => {
            chat.title = value;
            chat.customTitle = true;
            chat.updatedAt = Date.now();

            saveConversations();
            renderHistory();

            announce("Conversation renamed.");
        }
    );
}

function deleteChat(id) {
    const chat = conversations.find(
        item => item.id === id
    );

    if (!chat) return;

    showConfirm(
        "Delete conversation?",
        "This conversation will be removed from this browser.",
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

/* =========================================================
   CHAT HISTORY
   ========================================================= */

function renderHistory(filter = searchFilter) {
    if (!elements.chatHistory) return;

    elements.chatHistory.innerHTML = "";

    const normalized = filter.toLowerCase().trim();

    const chats = [...conversations]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .filter(chat => {
            if (!normalized) return true;

            return (
                chat.title.toLowerCase().includes(normalized) ||
                chat.messages.some(message =>
                    message.content.toLowerCase()
                        .includes(normalized)
                )
            );
        });

    if (!chats.length) {
        const empty = document.createElement("div");

        empty.className = "empty-history";

        empty.textContent = normalized
            ? "No matching conversations."
            : "Your conversations will appear here.";

        elements.chatHistory.appendChild(empty);

        return;
    }

    chats.forEach(chat => {
        const item = document.createElement("div");

        item.className =
            "history-item" +
            (chat.id === activeChatId ? " active" : "");

        const title = document.createElement("span");

        title.className = "history-item-title";
        title.textContent = chat.title;
        title.title = chat.title;

        const actions = document.createElement("div");

        actions.className = "history-item-actions";

        const rename = createButton(
            "Rename conversation",
            ICONS.edit,
            "history-action-btn",
            event => {
                event.stopPropagation();
                renameChat(chat);
            }
        );

        const remove = createButton(
            "Delete conversation",
            ICONS.delete,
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

        elements.chatHistory.appendChild(item);
    });
}

/* =========================================================
   MARKDOWN RENDERER
   ========================================================= */

function renderMarkdown(text) {
    let safe = escapeHTML(text);

    // Code blocks
    const codeBlocks = [];

    safe = safe.replace(
        /```([\w-]*)\n([\s\S]*?)```/g,
        (_, language, code) => {
            const index = codeBlocks.length;

            codeBlocks.push(`
                <pre><code>${code.trim()}</code></pre>
            `);

            return `%%CODE_${index}%%`;
        }
    );

    safe = safe.replace(
        /`([^`\n]+)`/g,
        "<code>$1</code>"
    );

    safe = safe.replace(
        /\*\*(.*?)\*\*/g,
        "<strong>$1</strong>"
    );

    safe = safe.replace(
        /\*(.*?)\*/g,
        "<em>$1</em>"
    );

    safe = safe.replace(
        /^### (.*)$/gm,
        "<h3>$1</h3>"
    );

    safe = safe.replace(
        /^## (.*)$/gm,
        "<h2>$1</h2>"
    );

    safe = safe.replace(
        /^# (.*)$/gm,
        "<h1>$1</h1>"
    );

    safe = safe.replace(
        /^> (.*)$/gm,
        "<blockquote>$1</blockquote>"
    );

    safe = safe.replace(
        /^\s*[-*] (.*)$/gm,
        "<li>$1</li>"
    );

    safe = safe.replace(
        /(<li>.*<\/li>)/gs,
        "<ul>$1</ul>"
    );

    safe = safe.replace(/\n/g, "<br>");

    codeBlocks.forEach((block, index) => {
        safe = safe.replace(
            `%%CODE_${index}%%`,
            block
        );
    });

    return safe;
}

/* =========================================================
   CLIPBOARD
   ========================================================= */

async function copyText(text) {
    try {
        if (
            navigator.clipboard &&
            window.isSecureContext
        ) {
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

            if (!success) throw new Error("Copy failed");
        }

        announce("Copied to clipboard.");

        return true;

    } catch (error) {
        console.error(error);
        announce("Unable to copy text.");
        return false;
    }
}

/* =========================================================
   MESSAGE ACTIONS
   ========================================================= */

async function editMessage(id) {
    if (isSending) return;

    const chat = getActiveChat();

    const message = getMessage(chat, id);

    if (!message || message.role !== "user") return;

    showEditor(
        "Edit your message",
        "Your previous AI response and subsequent messages will be regenerated.",
        message.content,
        async updatedText => {
            const index = chat.messages.findIndex(
                item => item.id === id
            );

            if (index < 0) return;

            // Keep the original conversation up to this message.
            chat.messages[index].content = updatedText;
            chat.messages[index].edited = true;

            // Remove everything after edited message.
            chat.messages = chat.messages.slice(0, index + 1);

            chat.updatedAt = Date.now();

            updateChatTitle(chat);

            saveConversations();

            renderHistory();
            renderChat();

            // IMPORTANT:
            // Generate the new response after the edited message.
            await generateResponse(chat, updatedText, index);
        }
    );
}

async function regenerateResponse(id) {
    if (isSending) return;

    const chat = getActiveChat();

    if (!chat) return;

    const index = chat.messages.findIndex(
        message => message.id === id
    );

    if (index < 0) return;

    if (chat.messages[index].role !== "assistant") return;

    let userIndex = index - 1;

    while (
        userIndex >= 0 &&
        chat.messages[userIndex].role !== "user"
    ) {
        userIndex--;
    }

    if (userIndex < 0) return;

    const userMessage = chat.messages[userIndex];

    chat.messages = chat.messages.slice(0, userIndex + 1);

    saveConversations();

    renderChat();

    await generateResponse(
        chat,
        userMessage.content,
        userIndex
    );
}

/* =========================================================
   MESSAGE RENDERING
   ========================================================= */

function renderMessage(message) {
    const wrapper = document.createElement("article");

    wrapper.className = `message ${message.role}`;
    wrapper.dataset.messageId = message.id;

    const content = document.createElement("div");

    content.className = "message-content";

    if (message.content) {
        content.innerHTML = renderMarkdown(message.content);
    }

    // Generated image
    if (message.image) {
        const image = document.createElement("img");

        image.src = message.image;
        image.alt = "AI generated image";
        image.loading = "lazy";

        image.style.width = "100%";
        image.style.maxWidth = "650px";

        content.appendChild(image);

        const download = document.createElement("a");

        download.href = message.image;
        download.download = "chataur-generated-image.jpg";
        download.textContent = "Download image";

        download.style.display = "inline-block";
        download.style.marginTop = "12px";
        download.style.color = "var(--accent)";

        content.appendChild(download);
    }

    // Uploaded images
    if (Array.isArray(message.attachments)) {
        message.attachments.forEach(attachment => {
            if (!attachment.data) return;

            const image = document.createElement("img");

            image.src = attachment.data;
            image.alt = attachment.name || "Attachment";

            content.appendChild(image);
        });
    }

    wrapper.appendChild(content);

    if (message.edited) {
        const edited = document.createElement("span");

        edited.className = "message-edited-label";
        edited.textContent = "Edited";

        wrapper.appendChild(edited);
    }

    const actions = document.createElement("div");

    actions.className = "message-actions";

    if (message.role === "user") {
        actions.append(
            createButton(
                "Edit message",
                ICONS.edit,
                "message-action-button edit-message-button",
                () => editMessage(message.id)
            ),

            createButton(
                "Copy message",
                ICONS.copy,
                "message-action-button copy-message-button",
                () => copyText(message.content)
            )
        );
    }

    if (message.role === "assistant") {
        actions.append(
            createButton(
                "Copy response",
                ICONS.copy,
                "message-action-button copy-message-button",
                () => copyText(message.content)
            ),

            createButton(
                "Regenerate response",
                ICONS.regenerate,
                "message-action-button regenerate-button",
                () => regenerateResponse(message.id)
            ),

            createButton(
                "Good response",
                ICONS.like,
                "message-action-button",
                event => {
                    event.currentTarget.classList.toggle("selected");
                    announce("Feedback recorded for this session.");
                }
            ),

            createButton(
                "Poor response",
                ICONS.dislike,
                "message-action-button",
                event => {
                    event.currentTarget.classList.toggle("selected");
                    announce("Feedback recorded for this session.");
                }
            )
        );
    }

    wrapper.appendChild(actions);

    elements.messagesContainer.appendChild(wrapper);
}

/* =========================================================
   CHAT RENDERING
   ========================================================= */

function renderChat() {
    const chat = getActiveChat();

    if (!elements.messagesContainer) return;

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

/* =========================================================
   TYPING INDICATOR
   ========================================================= */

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

/* =========================================================
   BACKEND REQUEST
   ========================================================= */

async function requestAI(message, chat, signal, images = []) {
    const history = chat.messages
        .slice(0, -1)
        .slice(-CONFIG.MAX_HISTORY)
        .map(item => ({
            role: item.role,
            content: item.content
        }));

    const response = await fetch(
        `${CONFIG.API_BASE}/api/chat`,
        {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            signal,

            body: JSON.stringify({
                message,
                history,
                images,
                autoImage: CONFIG.AUTO_IMAGE,
                conversationId: chat.id
            })
        }
    );

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error(
            "The AI server returned an invalid response."
        );
    }

    if (!response.ok || !data.success) {
        throw new Error(
            data.error ||
            `AI server error: ${response.status}`
        );
    }

    if (
        data.type === "image" &&
        typeof data.image === "string"
    ) {
        return {
            type: "image",
            reply: data.reply || "Your image is ready.",
            image: data.image
        };
    }

    if (typeof data.reply !== "string") {
        throw new Error("Invalid AI response format.");
    }

    return {
        type: "text",
        reply: data.reply
    };
}

/* =========================================================
   GENERATE RESPONSE
   ========================================================= */

async function generateResponse(chat, message, userIndex) {
    if (isSending) return;

    isSending = true;

    abortController = new AbortController();

    updateSendButton();

    showTyping();

    try {
        const userMessage = chat.messages[userIndex];

        const images = (
            userMessage.attachments || []
        )
            .filter(item => item.data)
            .map(item => item.data);

        const result = await requestAI(
            message,
            chat,
            abortController.signal,
            images
        );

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

        saveConversations();

        renderHistory();
        renderChat();

        announce(
            result.type === "image"
                ? "Image generated successfully."
                : "Response generated."
        );

    } catch (error) {
        console.error("ChatAUR request:", error);

        if (error.name === "AbortError") {
            announce("Generation stopped.");
        } else {
            // Do not insert a fake AI answer into history.
            announce(error.message || "Request failed.");
        }

    } finally {
        removeTyping();

        isSending = false;

        abortController = null;

        updateSendButton();

        elements.messageInput?.focus();
    }
}

/* =========================================================
   SEND MESSAGE
   ========================================================= */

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

    const attachments = selectedFiles.map(file => ({
        name: file.name,
        type: file.type,
        data: file.data
    }));

    const userMessage = {
        id: generateId(),
        role: "user",
        content: message,
        attachments,
        timestamp: Date.now()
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

    await generateResponse(chat, message, userIndex);
}

/* =========================================================
   STOP GENERATION
   ========================================================= */

function stopGeneration() {
    if (abortController) {
        abortController.abort();
        announce("Stopping generation...");
    }
}

/* =========================================================
   SEND BUTTON
   ========================================================= */

function updateSendButton() {
    if (!elements.sendBtn) return;

    const hasText =
        elements.messageInput.value.trim().length > 0;

    const hasFiles = selectedFiles.length > 0;

    elements.sendBtn.disabled =
        (!hasText && !hasFiles) && !isSending;

    if (isSending) {
        elements.sendBtn.title = "Stop generation";
        elements.sendBtn.setAttribute("aria-label", "Stop generation");
    } else {
        elements.sendBtn.title = "Send message";
        elements.sendBtn.setAttribute("aria-label", "Send message");
    }
}

function autoResizeTextarea() {
    if (!elements.messageInput) return;

    elements.messageInput.style.height = "auto";

    elements.messageInput.style.height =
        Math.min(
            elements.messageInput.scrollHeight,
            180
        ) + "px";
}

/* =========================================================
   ATTACHMENTS
   ========================================================= */

function readFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;

        reader.readAsDataURL(file);
    });
}

async function handleFiles(files) {
    for (const file of Array.from(files)) {
        if (selectedFiles.length >= CONFIG.MAX_FILES) {
            announce("Maximum two images per message.");
            break;
        }

        if (!file.type.startsWith("image/")) {
            announce("Only image attachments are supported.");
            continue;
        }

        if (file.size > CONFIG.MAX_FILE_SIZE) {
            announce("Image must be under 4 MB.");
            continue;
        }

        try {
            const data = await readFile(file);

            selectedFiles.push({
                name: file.name,
                type: file.type,
                data
            });

        } catch {
            announce("Unable to read image.");
        }
    }

    renderAttachments();
    updateSendButton();
}

function renderAttachments() {
    if (!elements.attachmentPreview) return;

    elements.attachmentPreview.innerHTML = "";

    elements.attachmentPreview.hidden =
        selectedFiles.length === 0;

    selectedFiles.forEach((file, index) => {
        const item = document.createElement("div");

        item.className = "attachment-item";

        const name = document.createElement("span");

        name.textContent = file.name;

        const remove = document.createElement("button");

        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Remove attachment");

        remove.addEventListener("click", () => {
            selectedFiles.splice(index, 1);

            renderAttachments();
            updateSendButton();
        });

        item.append(name, remove);

        elements.attachmentPreview.appendChild(item);
    });
}

/* =========================================================
   THEME
   ========================================================= */

function applyTheme(theme) {
    const dark = theme === "dark";

    document.body.classList.toggle("dark-theme", dark);

    safeSet(CONFIG.THEME_KEY, theme);

    document.querySelector('meta[name="theme-color"]')
        ?.setAttribute(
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
    const dark =
        document.body.classList.contains("dark-theme");

    applyTheme(dark ? "light" : "dark");
}

function initializeTheme() {
    applyTheme(safeGet(CONFIG.THEME_KEY) || "light");
}

/* =========================================================
   MOBILE SIDEBAR
   ========================================================= */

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

/* =========================================================
   MODALS
   ========================================================= */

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
    document.querySelectorAll(".modal-backdrop")
        .forEach(closeModal);

    elements.modelDropdown?.classList.remove("open");
}

/* =========================================================
   SEARCH
   ========================================================= */

function searchChats() {
    showEditor(
        "Search conversations",
        "Search titles and messages.",
        searchFilter,
        value => {
            searchFilter = value;
            renderHistory(searchFilter);
        }
    );
}

/* =========================================================
   SHARE
   ========================================================= */

async function shareChat() {
    const chat = getActiveChat();

    if (!chat || !chat.messages.length) {
        announce("No conversation to share.");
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

/* =========================================================
   VOICE INPUT
   ========================================================= */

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
        announce("Voice input failed.");
    };

    recognition.onend = () => {
        elements.voiceBtn.classList.remove("recording");
    };

    elements.voiceBtn.addEventListener("click", () => {
        try {
            recognition.start();
        } catch (error) {
            console.warn(error);
        }
    });
}

/* =========================================================
   SERVICE WORKER
   ========================================================= */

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
            "ChatAUR Service Worker registered:",
            registration.scope
        );

        registration.update().catch(() => {});

    } catch (error) {
        console.error(
            "Service Worker registration failed:",
            error
        );
    }
}

/* =========================================================
   KEYBOARD SHORTCUTS
   ========================================================= */

document.addEventListener("keydown", event => {
    if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
    ) {
        event.preventDefault();

        if (!isSending) createChat();
    }

    if (event.key === "Escape") {
        closeAllModals();
        closeSidebar();
    }
});

/* =========================================================
   EVENT LISTENERS
   ========================================================= */

function listen(element, event, callback) {
    element?.addEventListener(event, callback);
}

// New chat
listen(elements.newChatBtn, "click", createChat);

// Send / Stop
listen(elements.sendBtn, "click", () => {
    if (isSending) {
        stopGeneration();
    } else {
        sendMessage();
    }
});

// Input
listen(elements.messageInput, "input", () => {
    autoResizeTextarea();
    updateSendButton();
});

// Enter to send
listen(elements.messageInput, "keydown", event => {
    if (
        event.key === "Enter" &&
        !event.shiftKey &&
        !event.isComposing
    ) {
        event.preventDefault();
        sendMessage();
    }
});

// Sidebar
listen(elements.menuBtn, "click", openSidebar);
listen(elements.closeSidebar, "click", closeSidebar);
listen(elements.overlay, "click", closeSidebar);

// Theme
listen(elements.themeToggle, "click", toggleTheme);
listen(elements.settingsThemeBtn, "click", toggleTheme);

// Tools
listen(elements.toolsBtn, "click", () => {
    openModal(elements.toolsModal);
});

listen(elements.exploreToolsBtn, "click", () => {
    openModal(elements.toolsModal);
});

// Settings
listen(elements.settingsBtn, "click", () => {
    openModal(elements.settingsModal);
});

// Search
listen(elements.searchChatsBtn, "click", searchChats);

// Share
listen(elements.shareBtn, "click", shareChat);

// Attachments
listen(elements.attachBtn, "click", () => {
    elements.fileInput?.click();
});

listen(elements.fileInput, "change", async event => {
    await handleFiles(event.target.files);
    event.target.value = "";
});

// Model dropdown
listen(elements.modelSelector, "click", () => {
    elements.modelDropdown?.classList.toggle("open");
});

document.addEventListener("click", event => {
    if (
        elements.modelDropdown &&
        elements.modelSelector &&
        !elements.modelSelector.contains(event.target) &&
        !elements.modelDropdown.contains(event.target)
    ) {
        elements.modelDropdown.classList.remove("open");
    }
});

// Modal close
document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
        closeModal(
            $("#" + button.dataset.close)
        );
    });
});

document.querySelectorAll(".modal-backdrop").forEach(modal => {
    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeModal(modal);
        }
    });
});

// Suggestions
document.querySelectorAll("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
        elements.messageInput.value =
            button.dataset.prompt || "";

        autoResizeTextarea();
        updateSendButton();

        elements.messageInput.focus();
    });
});

// Profile
listen(elements.profileBtn, "click", () => {
    announce("Account management requires login integration.");
});

/* =========================================================
   INITIALIZATION
   ========================================================= */

function initializeApp() {
    initializeTheme();

    initializeVoice();

    if (
        !conversations.some(chat => chat.id === activeChatId)
    ) {
        activeChatId = conversations[0]?.id || null;
    }

    saveActiveChat();

    renderHistory();

    renderChat();

    renderAttachments();

    updateSendButton();

    registerServiceWorker();

    console.log(
        "%cChatAUR 4.0",
        "font-size:24px;font-weight:800;color:#7057d9"
    );

    console.log("ChatAUR initialized.");
}

initializeApp();
