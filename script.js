
/* ============================================================
   ChatAUR — PREMIUM FRONTEND ENGINE
   Developed by AUR Digital
   Version 6.0.0

   FRONTEND FEATURES
   - AI conversations
   - Persistent chat history
   - New / Rename / Delete conversations
   - Search conversations
   - Edit user messages
   - Copy user messages
   - Copy AI responses
   - Regenerate AI responses
   - AI response feedback (Like / Dislike)
   - Image generation and display
   - Image and text attachments
   - Voice input
   - Light / Dark theme
   - Automatic logo switching
   - Mobile responsive sidebar
   - PWA installation
   - Share conversations
   - Keyboard shortcuts
   - Safe message rendering
   - Request cancellation and timeout
   - Improved error handling

   BACKEND
   Cloudflare Workers AI

   API:
   POST /api/chat

   ============================================================ */

"use strict";


/* ============================================================
   01. CONFIGURATION
   ============================================================ */

const CONFIG = Object.freeze({

    APP_NAME: "ChatAUR",

    VERSION: "6.0.0",

    API_URL:
        "https://chataur-ai.mushtarcontracting.workers.dev/api/chat",

    STORAGE: {
        CHATS: "chataur_conversations",
        ACTIVE: "chataur_active_chat",
        THEME: "chataur_theme"
    },

    MAX_MESSAGE_LENGTH: 12000,

    MAX_FILES: 4,

    MAX_FILE_SIZE: 4 * 1024 * 1024,

    MAX_HISTORY: 16,

    REQUEST_TIMEOUT: 120000,

    MAX_INPUT_HEIGHT: 220,

    WELCOME_TITLE: "What can I help you with?",

    LOGOS: {
        LIGHT: "logo-light.png",
        DARK: "logo-dark.png"
    }

});


/* ============================================================
   02. DOM ELEMENTS
   ============================================================ */

const $ = id => document.getElementById(id);

const DOM = {

    sidebar: $("sidebar"),
    overlay: $("sidebarOverlay"),
    menu: $("menuBtn"),
    closeSidebar: $("closeSidebar"),

    newChat: $("newChatBtn"),
    searchChats: $("searchChatsBtn"),
    chatHistory: $("chatHistory"),
    emptyHistory: $("emptyHistory"),

    welcome: $("welcomeScreen"),
    messages: $("messagesContainer"),
    chatArea: $("chatArea"),

    input: $("messageInput"),
    send: $("sendBtn"),

    theme: $("themeToggle"),
    settingsTheme: $("settingsThemeBtn"),

    tools: $("toolsBtn"),
    exploreTools: $("exploreToolsBtn"),
    settings: $("settingsBtn"),

    toolsModal: $("toolsModal"),
    settingsModal: $("settingsModal"),

    modelSelector: $("modelSelector"),
    modelDropdown: $("modelDropdown"),

    attach: $("attachBtn"),
    fileInput: $("fileInput"),
    attachmentPreview: $("attachmentPreview"),

    voice: $("voiceBtn"),
    share: $("shareBtn"),

    install: $("settingsInstallBtn"),

    profile: $("profileBtn"),

    connection: $("connectionStatus"),
    status: $("statusMessage")

};


/* ============================================================
   03. APPLICATION STATE
   ============================================================ */

const State = {

    chats: [],

    activeChatId: null,

    attachments: [],

    isSending: false,

    isRecording: false,

    recognition: null,

    abortController: null,

    installPrompt: null,

    pendingEdit: null,

    requestId: 0,

    lastRequest: null

};


/* ============================================================
   04. SVG ICON SYSTEM
   ============================================================ */

const ICONS = {

    edit: `
        <svg viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="1.8"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20h9"/>
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>
        </svg>
    `,

    copy: `
        <svg viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="1.8"
             stroke-linecap="round" stroke-linejoin="round">
            <rect x="8" y="8" width="13" height="13" rx="2"/>
            <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>
        </svg>
    `,

    retry: `
        <svg viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="1.8"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 7v5h-5"/>
            <path d="M4 17v-5h5"/>
            <path d="M5.6 9a7 7 0 0 1 11.6-2L20 12"/>
            <path d="M4 12l2.8 5a7 7 0 0 0 11.6-2"/>
        </svg>
    `,

    like: `
        <svg viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="1.8"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M7 10v12"/>
            <path d="M15 5.9 14 10h5.7a2 2 0 0 1 2 2.3l-1.3 8a2 2 0 0 1-2 1.7H7V10l4.2-7a2.2 2.2 0 0 1 3.8 2.9Z"/>
            <path d="M3 10h4v12H3z"/>
        </svg>
    `,

    dislike: `
        <svg viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="1.8"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M7 14V2"/>
            <path d="m15 18  -1-4h5.7a2 2 0 0 0 2-2.3l-1.3-8a2 2 0 0 0-2-1.7H7v12l4.2 7a2.2 2.2 0 0 0 3.8-2.9Z"/>
            <path d="M3 2h4v12H3z"/>
        </svg>
    `,

    delete: `
        <svg viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="1.8"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 6h18"/>
            <path d="M8 6V4h8v2"/>
            <path d="m19 6-1 14H6L5 6"/>
            <path d="M10 11v5M14 11v5"/>
        </svg>
    `,

    more: `
        <svg viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="1.6"/>
            <circle cx="12" cy="12" r="1.6"/>
            <circle cx="19" cy="12" r="1.6"/>
        </svg>
    `

};


function createIcon(name) {

    const template = document.createElement("span");

    template.className = "action-icon";

    template.innerHTML = ICONS[name] || "";

    return template;

}


/* ============================================================
   05. GENERAL UTILITIES
   ============================================================ */

function createId() {

    return (
        Date.now().toString(36) +
        Math.random().toString(36).slice(2, 10)
    );

}


function now() {

    return Date.now();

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


function notify(message) {

    if (!DOM.status) return;

    DOM.status.textContent = "";

    requestAnimationFrame(() => {

        DOM.status.textContent = message;

    });

}


function safeStorageRead(key, fallback) {

    try {

        const value = localStorage.getItem(key);

        return value ? JSON.parse(value) : fallback;

    } catch (error) {

        console.error("Storage read error:", error);

        return fallback;

    }

}


function saveStorage() {

    try {

        localStorage.setItem(
            CONFIG.STORAGE.CHATS,
            JSON.stringify(State.chats)
        );

        localStorage.setItem(
            CONFIG.STORAGE.ACTIVE,
            State.activeChatId || ""
        );

    } catch (error) {

        console.error("ChatAUR storage error:", error);

        notify("Unable to save changes. Browser storage may be full.");

    }

}


function scrollToBottom() {

    requestAnimationFrame(() => {

        if (DOM.chatArea) {

            DOM.chatArea.scrollTo({

                top: DOM.chatArea.scrollHeight,

                behavior: "smooth"

            });

        }

    });

}


function getActiveChat() {

    return State.chats.find(
        chat => chat.id === State.activeChatId
    );

}


function setConnection(online) {

    if (!DOM.connection) return;

    DOM.connection.classList.toggle("offline", !online);

    const label = DOM.connection.querySelector(
        ".connection-label"
    );

    if (label) {

        label.textContent = online
            ? "AI Assistant"
            : "Connection unavailable";

    }

}


/* ============================================================
   06. CHAT STORAGE
   ============================================================ */

function loadChats() {

    const saved = safeStorageRead(
        CONFIG.STORAGE.CHATS,
        []
    );

    State.chats = Array.isArray(saved)

        ? saved.filter(chat =>

            chat &&
            typeof chat.id === "string" &&
            Array.isArray(chat.messages)

        )

        : [];

    State.chats.forEach(chat => {

        chat.messages = chat.messages.filter(message =>

            message &&
            typeof message.id === "string" &&
            ["user", "assistant"].includes(message.role)

        );

    });

    State.activeChatId =
        localStorage.getItem(CONFIG.STORAGE.ACTIVE);

    if (!getActiveChat()) {

        State.activeChatId = null;

    }

    renderHistory();

    if (State.activeChatId) {

        openChat(State.activeChatId);

    } else {

        showWelcome();

    }

}


function createChat() {

    if (State.isSending) {

        notify("Please wait for the current response.");

        return;

    }

    State.pendingEdit = null;

    const chat = {

        id: createId(),

        title: "New conversation",

        createdAt: now(),

        updatedAt: now(),

        messages: []

    };

    State.chats.unshift(chat);

    State.activeChatId = chat.id;

    saveStorage();

    renderHistory();

    showWelcome();

    if (DOM.input) {

        DOM.input.value = "";

        DOM.input.focus();

    }

    clearAttachments();

    updateSendButton();

    closeSidebar();

    return chat;

}


function updateChat(chat) {

    if (!chat) return;

    chat.updatedAt = now();

    State.chats.sort(
        (a, b) => b.updatedAt - a.updatedAt
    );

    saveStorage();

    renderHistory();

}


function renameChatFromMessage(chat) {

    if (!chat || !chat.messages.length) return;

    const firstUser = chat.messages.find(
        message => message.role === "user"
    );

    if (!firstUser) return;

    const title = firstUser.content
        .replace(/\s+/g, " ")
        .trim();

    chat.title = title.length > 38
        ? title.slice(0, 38) + "..."
        : title;

}


function renameChat(id) {

    const chat = State.chats.find(
        item => item.id === id
    );

    if (!chat) return;

    const name = prompt(
        "Enter a new conversation name:",
        chat.title
    );

    if (name === null) return;

    const cleanName = name.trim();

    if (!cleanName) {

        notify("Conversation name cannot be empty.");

        return;

    }

    chat.title = cleanName.slice(0, 80);

    updateChat(chat);

    notify("Conversation renamed.");

}


function deleteChat(id) {

    const chat = State.chats.find(
        item => item.id === id
    );

    if (!chat) return;

    if (!confirm("Delete this conversation permanently?")) {

        return;

    }

    State.chats = State.chats.filter(
        item => item.id !== id
    );

    if (State.activeChatId === id) {

        State.activeChatId = null;

        State.pendingEdit = null;

        showWelcome();

    }

    saveStorage();

    renderHistory();

    notify("Conversation deleted.");

}


/* ============================================================
   07. SIDEBAR HISTORY
   ============================================================ */

function createHistoryAction(icon, title, callback) {

    const button = document.createElement("button");

    button.type = "button";

    button.className = "history-action";

    button.title = title;

    button.setAttribute("aria-label", title);

    button.appendChild(createIcon(icon));

    button.addEventListener("click", event => {

        event.stopPropagation();

        callback();

    });

    return button;

}


function renderHistory() {

    if (!DOM.chatHistory) return;

    DOM.chatHistory.innerHTML = "";

    if (!State.chats.length) {

        const empty = createEmptyHistory();

        DOM.chatHistory.appendChild(empty);

        return;

    }

    State.chats.forEach(chat => {

        const item = document.createElement("div");

        item.className = "history-item";

        item.classList.toggle(
            "active",
            chat.id === State.activeChatId
        );

        item.setAttribute("data-chat-id", chat.id);

        const title = document.createElement("span");

        title.className = "history-item-title";

        title.textContent =
            chat.title || "New conversation";

        title.title = title.textContent;

        const actions = document.createElement("div");

        actions.className = "history-item-actions";

        actions.appendChild(
            createHistoryAction(
                "edit",
                "Rename conversation",
                () => renameChat(chat.id)
            )
        );

        actions.appendChild(
            createHistoryAction(
                "delete",
                "Delete conversation",
                () => deleteChat(chat.id)
            )
        );

        item.addEventListener("click", () => {

            openChat(chat.id);

            closeSidebar();

        });

        item.append(title, actions);

        DOM.chatHistory.appendChild(item);

    });

}


function createEmptyHistory() {

    const div = document.createElement("div");

    div.className = "empty-history";

    div.textContent =
        "Your conversations will appear here.";

    return div;

}


/* ============================================================
   08. WELCOME SCREEN
   ============================================================ */

function showWelcome() {

    if (DOM.welcome) {

        DOM.welcome.hidden = false;

    }

    if (DOM.messages) {

        DOM.messages.hidden = true;

        DOM.messages.innerHTML = "";

    }

    renderHistory();

}


function hideWelcome() {

    if (DOM.welcome) {

        DOM.welcome.hidden = true;

    }

    if (DOM.messages) {

        DOM.messages.hidden = false;

    }

}


function openChat(id) {

    const chat = State.chats.find(
        item => item.id === id
    );

    if (!chat) return;

    State.activeChatId = id;

    State.pendingEdit = null;

    saveStorage();

    hideWelcome();

    DOM.messages.innerHTML = "";

    chat.messages.forEach(message => {

        renderMessage(message, false);

    });

    renderHistory();

    scrollToBottom();

}


/* ============================================================
   09. MESSAGE CONTENT RENDERING
   ============================================================ */

function renderSafeText(container, content) {

    const text = String(content || "");

    const segments = text.split(
        /```([\w-]*)\n?([\s\S]*?)```/g
    );

    for (let i = 0; i < segments.length; i += 3) {

        const ordinary = segments[i];

        if (ordinary) {

            const paragraph = document.createElement("div");

            paragraph.className = "message-text";

            paragraph.textContent = ordinary;

            container.appendChild(paragraph);

        }

        if (i + 1 < segments.length) {

            const pre = document.createElement("pre");

            const code = document.createElement("code");

            code.className = segments[i + 1] || "";

            code.textContent = segments[i + 2] || "";

            pre.appendChild(code);

            container.appendChild(pre);

        }

    }

}


/* ============================================================
   10. MESSAGE ACTION BUTTONS
   ============================================================ */

function makeActionButton(icon, title, callback, extraClass = "") {

    const button = document.createElement("button");

    button.type = "button";

    button.className = `message-action-btn ${extraClass}`.trim();

    button.title = title;

    button.setAttribute("aria-label", title);

    button.appendChild(createIcon(icon));

    button.addEventListener("click", callback);

    return button;

}


function addMessageActions(wrapper, message) {

    const actions = document.createElement("div");

    actions.className = "message-actions";

    if (message.role === "user") {

        actions.appendChild(

            makeActionButton(
                "edit",
                "Edit message",
                () => editMessage(message.id)
            )

        );

        actions.appendChild(

            makeActionButton(
                "copy",
                "Copy message",
                () => copyText(message.content || "")
            )

        );

    }


    if (message.role === "assistant") {

        actions.appendChild(

            makeActionButton(
                "copy",
                "Copy response",
                () => copyText(message.content || "")
            )

        );

        actions.appendChild(

            makeActionButton(
                "retry",
                "Regenerate response",
                () => regenerateMessage(message.id)
            )

        );

        const like = makeActionButton(
            "like",
            "Good response",
            () => rateMessage(message.id, "like"),
            "feedback-btn"
        );

        const dislike = makeActionButton(
            "dislike",
            "Bad response",
            () => rateMessage(message.id, "dislike"),
            "feedback-btn"
        );

        like.classList.toggle(
            "selected",
            message.feedback === "like"
        );

        dislike.classList.toggle(
            "selected",
            message.feedback === "dislike"
        );

        actions.append(like, dislike);

    }

    wrapper.appendChild(actions);

}


/* ============================================================
   11. MESSAGE RENDERING
   ============================================================ */

function renderMessage(message, animate = true) {

    const wrapper = document.createElement("article");

    wrapper.className = `message ${message.role}`;

    wrapper.dataset.messageId = message.id;

    if (!animate) {

        wrapper.style.animation = "none";

    }

    const content = document.createElement("div");

    content.className = "message-content";

    if (message.image) {

        const image = document.createElement("img");

        image.src = message.image;

        image.alt = "Generated image";

        image.loading = "lazy";

        image.className = "generated-image";

        image.addEventListener("click", () => {

            const link = document.createElement("a");

            link.href = message.image;

            link.target = "_blank";

            link.rel = "noopener noreferrer";

            link.click();

        });

        content.appendChild(image);

    }

    if (message.content) {

        renderSafeText(content, message.content);

    }

    wrapper.appendChild(content);

    if (!message.loading) {

        addMessageActions(wrapper, message);

    }

    DOM.messages.appendChild(wrapper);

    if (animate) {

        scrollToBottom();

    }

    return wrapper;

}


/* ============================================================
   12. ADD MESSAGE
   ============================================================ */

function addMessageToChat(chat, role, content, extra = {}) {

    if (!chat) return null;

    const message = {

        id: createId(),

        role,

        content: String(content || ""),

        timestamp: now(),

        ...extra

    };

    chat.messages.push(message);

    if (role === "user") {

        renameChatFromMessage(chat);

    }

    chat.updatedAt = now();

    saveStorage();

    renderHistory();

    if (State.activeChatId === chat.id) {

        hideWelcome();

        renderMessage(message);

    }

    return message;

}


function addMessage(role, content, extra = {}) {

    const chat = getActiveChat() || createChat();

    return addMessageToChat(
        chat,
        role,
        content,
        extra
    );

}


/* ============================================================
   13. TYPING INDICATOR
   ============================================================ */

function showTyping() {

    hideTyping();

    if (!DOM.messages) return;

    const wrapper = document.createElement("div");

    wrapper.className =
        "message assistant typing-message";

    wrapper.id = "typingIndicator";

    const indicator = document.createElement("div");

    indicator.className = "typing-indicator";

    for (let i = 0; i < 3; i++) {

        indicator.appendChild(
            document.createElement("span")
        );

    }

    wrapper.appendChild(indicator);

    DOM.messages.appendChild(wrapper);

    scrollToBottom();

}


function hideTyping() {

    $("typingIndicator")?.remove();

}


/* ============================================================
   14. FILE READING
   ============================================================ */

function readFileAsDataURL(file) {

    return new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);

        reader.onerror = () => reject(
            new Error("Unable to read file.")
        );

        reader.readAsDataURL(file);

    });

}


function readFileAsText(file) {

    return new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onload = () => resolve(
            String(reader.result || "")
        );

        reader.onerror = () => reject(
            new Error("Unable to read text file.")
        );

        reader.readAsText(file);

    });

}


/* ============================================================
   15. ADD ATTACHMENTS
   ============================================================ */

async function addFiles(files) {

    const selected = Array.from(files || []);

    for (const file of selected) {

        if (State.attachments.length >= CONFIG.MAX_FILES) {

            notify(`Maximum ${CONFIG.MAX_FILES} files allowed.`);

            break;

        }

        if (file.size > CONFIG.MAX_FILE_SIZE) {

            notify(`${file.name} exceeds the 4 MB limit.`);

            continue;

        }

        const isImage = file.type.startsWith("image/");

        const isText = [

            "text/plain",
            "text/csv"

        ].includes(file.type) ||
            /\.(txt|csv)$/i.test(file.name);

        if (!isImage && !isText) {

            notify(
                `${file.name}: This format is not supported by the current frontend.`
            );

            continue;

        }

        try {

            const attachment = {

                id: createId(),

                name: file.name,

                type: file.type || "application/octet-stream",

                size: file.size,

                data: null,

                text: null

            };

            if (isImage) {

                const result = await readFileAsDataURL(file);

                attachment.data = result.split(",")[1];

            } else {

                attachment.text = await readFileAsText(file);

            }

            State.attachments.push(attachment);

        } catch (error) {

            console.error(error);

            notify(`Could not read ${file.name}.`);

        }

    }

    renderAttachments();

    updateSendButton();

}


function renderAttachments() {

    if (!DOM.attachmentPreview) return;

    DOM.attachmentPreview.innerHTML = "";

    DOM.attachmentPreview.hidden =
        State.attachments.length === 0;

    State.attachments.forEach(file => {

        const item = document.createElement("div");

        item.className = "attachment-item";

        const name = document.createElement("span");

        name.textContent = file.name;

        const remove = document.createElement("button");

        remove.type = "button";

        remove.textContent = "×";

        remove.title = "Remove attachment";

        remove.setAttribute(
            "aria-label",
            `Remove ${file.name}`
        );

        remove.addEventListener("click", () => {

            State.attachments = State.attachments.filter(
                attachment => attachment.id !== file.id
            );

            renderAttachments();

            updateSendButton();

        });

        item.append(name, remove);

        DOM.attachmentPreview.appendChild(item);

    });

}


function clearAttachments() {

    State.attachments = [];

    renderAttachments();

    if (DOM.fileInput) {

        DOM.fileInput.value = "";

    }

}


function prepareAttachments() {

    return State.attachments.map(file => ({

        name: file.name,

        type: file.type,

        data: file.data,

        text: file.text

    }));

}


/* ============================================================
   16. CHAT API
   ============================================================ */

async function requestAI(message, attachments = [], history = []) {

    const controller = new AbortController();

    State.abortController = controller;

    const timeout = setTimeout(

        () => controller.abort(),

        CONFIG.REQUEST_TIMEOUT

    );

    try {

        const response = await fetch(CONFIG.API_URL, {

            method: "POST",

            headers: {

                "Content-Type": "application/json"

            },

            body: JSON.stringify({

                message,

                attachments,

                history,

                autoImage: true

            }),

            signal: controller.signal

        });

        let data;

        try {

            data = await response.json();

        } catch {

            throw new Error(
                "The server returned an invalid response."
            );

        }

        if (!response.ok || !data.success) {

            throw new Error(

                data.error ||
                data.details ||
                `Server error: ${response.status}`

            );

        }

        setConnection(true);

        return data;

    } catch (error) {

        if (error.name === "AbortError") {

            throw new Error(
                "Request timed out. Please try again."
            );

        }

        if (!navigator.onLine) {

            setConnection(false);

            throw new Error(
                "Please check your internet connection."
            );

        }

        if (error instanceof TypeError) {

            setConnection(false);

            throw new Error(
                "Unable to connect to ChatAUR AI."
            );

        }

        throw error;

    } finally {

        clearTimeout(timeout);

        if (State.abortController === controller) {

            State.abortController = null;

        }

    }

}


/* ============================================================
   17. HISTORY BUILDER
   ============================================================ */

function buildHistory(chat, limit = CONFIG.MAX_HISTORY) {

    return chat.messages

        .filter(message =>

            ["user", "assistant"].includes(message.role) &&
            !message.loading

        )

        .slice(-limit)

        .map(message => ({

            role: message.role,

            content: message.content || ""

        }));

}


/* ============================================================
   18. MAIN SEND FUNCTION
   ============================================================ */

async function sendMessage(customMessage = null) {

    if (State.isSending) return;

    const message = String(

        customMessage !== null
            ? customMessage
            : DOM.input?.value || ""

    ).trim();

    if (!message && !State.attachments.length) return;

    if (message.length > CONFIG.MAX_MESSAGE_LENGTH) {

        notify("Your message is too long.");

        return;

    }

    let chat = getActiveChat();

    if (!chat) {

        chat = createChat();

    }

    const outgoingFiles = prepareAttachments();

    const outgoingMessage = message ||
        "Please analyze the attached file.";

    // Editing is committed only when the user sends.
    if (State.pendingEdit) {

        const pending = State.pendingEdit;

        if (pending.chatId !== chat.id) {

            State.pendingEdit = null;

        } else {

            const index = chat.messages.findIndex(
                item => item.id === pending.messageId
            );

            if (index >= 0) {

                chat.messages = chat.messages.slice(0, index);

            }

            State.pendingEdit = null;

        }

    }

    const history = buildHistory(chat);

    const chatId = chat.id;

    const requestNumber = ++State.requestId;

    const userContent = outgoingMessage +

        (

            outgoingFiles.length

                ? "\n\nAttached: " +
                  outgoingFiles.map(file => file.name).join(", ")

                : ""

        );

    addMessageToChat(
        chat,
        "user",
        userContent
    );

    State.lastRequest = {

        message: outgoingMessage,

        attachments: outgoingFiles,

        chatId

    };

    if (DOM.input) {

        DOM.input.value = "";

        DOM.input.style.height = "auto";

    }

    clearAttachments();

    State.isSending = true;

    updateSendButton();

    showTyping();

    try {

        const result = await requestAI(

            outgoingMessage,

            outgoingFiles,

            history

        );

        hideTyping();

        if (requestNumber !== State.requestId) return;

        const activeChat = State.chats.find(
            item => item.id === chatId
        );

        if (!activeChat) return;

        if (result.type === "image" && result.image) {

            addMessageToChat(

                activeChat,

                "assistant",

                result.reply || "Your image has been generated.",

                { image: result.image }

            );

        } else {

            addMessageToChat(

                activeChat,

                "assistant",

                result.reply || "I couldn't generate a response."

            );

        }

        notify("Response received.");

    } catch (error) {

        hideTyping();

        console.error("ChatAUR request:", error);

        const activeChat = State.chats.find(
            item => item.id === chatId
        );

        if (activeChat) {

            addMessageToChat(

                activeChat,

                "assistant",

                `I couldn't complete your request.\n\n${error.message}`

            );

        }

        notify(error.message);

    } finally {

        if (requestNumber === State.requestId) {

            State.isSending = false;

            hideTyping();

            updateSendButton();

        }

        if (State.activeChatId === chatId) {

            DOM.input?.focus();

        }

    }

}


/* ============================================================
   19. REGENERATE RESPONSE
   ============================================================ */

async function regenerateMessage(messageId) {

    if (State.isSending) return;

    const chat = getActiveChat();

    if (!chat) return;

    const index = chat.messages.findIndex(
        message => message.id === messageId
    );

    if (index < 0) return;

    const previousUser = chat.messages

        .slice(0, index)

        .reverse()

        .find(message => message.role === "user");

    if (!previousUser) {

        notify("Original user message not found.");

        return;

    }

    const userIndex = chat.messages.findIndex(
        message => message.id === previousUser.id
    );

    const history = chat.messages

        .slice(0, userIndex)

        .filter(message =>

            ["user", "assistant"].includes(message.role)

        )

        .slice(-CONFIG.MAX_HISTORY)

        .map(message => ({

            role: message.role,

            content: message.content || ""

        }));

    const prompt = previousUser.content
        .replace(/\n\nAttached: .+$/s, "")
        .trim();

    // Remove the old answer and everything after it.
    chat.messages = chat.messages.slice(0, userIndex + 1);

    updateChat(chat);

    openChat(chat.id);

    const chatId = chat.id;

    const requestNumber = ++State.requestId;

    State.isSending = true;

    updateSendButton();

    showTyping();

    try {

        const result = await requestAI(
            prompt,
            [],
            history
        );

        hideTyping();

        if (requestNumber !== State.requestId) return;

        const activeChat = State.chats.find(
            item => item.id === chatId
        );

        if (!activeChat) return;

        addMessageToChat(

            activeChat,

            "assistant",

            result.reply || "No response received.",

            result.type === "image" && result.image

                ? { image: result.image }

                : {}

        );

        notify("Response regenerated.");

    } catch (error) {

        hideTyping();

        const activeChat = State.chats.find(
            item => item.id === chatId
        );

        if (activeChat) {

            addMessageToChat(

                activeChat,

                "assistant",

                `Regeneration failed: ${error.message}`

            );

        }

        notify(error.message);

    } finally {

        if (requestNumber === State.requestId) {

            State.isSending = false;

            hideTyping();

            updateSendButton();

        }

    }

}


/* ============================================================
   20. EDIT USER MESSAGE
   ============================================================ */

function editMessage(id) {

    if (State.isSending) {

        notify("Please wait for the current response.");

        return;

    }

    const chat = getActiveChat();

    if (!chat) return;

    const message = chat.messages.find(
        item => item.id === id
    );

    if (!message || message.role !== "user") return;

    State.pendingEdit = {

        chatId: chat.id,

        messageId: id

    };

    DOM.input.value = message.content
        .replace(/\n\nAttached: .+$/s, "");

    DOM.input.focus();

    DOM.input.style.height = "auto";

    DOM.input.style.height =

        Math.min(
            DOM.input.scrollHeight,
            CONFIG.MAX_INPUT_HEIGHT
        ) + "px";

    updateSendButton();

    notify("Edit your message and send it again.");

}


/* ============================================================
   21. RESPONSE FEEDBACK
   ============================================================ */

function rateMessage(id, rating) {

    const chat = getActiveChat();

    if (!chat) return;

    const message = chat.messages.find(
        item => item.id === id
    );

    if (!message || message.role !== "assistant") return;

    message.feedback = message.feedback === rating
        ? null
        : rating;

    saveStorage();

    const wrapper = DOM.messages.querySelector(
        `[data-message-id="${CSS.escape(id)}"]`
    );

    if (!wrapper) return;

    const buttons = wrapper.querySelectorAll(".feedback-btn");

    buttons.forEach(button => {

        const isLike =
            button.getAttribute("aria-label") === "Good response";

        button.classList.toggle(
            "selected",
            message.feedback === (isLike ? "like" : "dislike")
        );

    });

    notify(
        message.feedback === "like"
            ? "Thanks for your feedback."
            : message.feedback === "dislike"
                ? "Thanks for your feedback."
                : "Feedback removed."
    );

}


/* ============================================================
   22. SEND BUTTON STATE
   ============================================================ */

function updateSendButton() {

    if (!DOM.send) return;

    const hasContent =

        Boolean(DOM.input?.value.trim()) ||

        State.attachments.length > 0;

    DOM.send.disabled =
        !hasContent || State.isSending;

    DOM.send.setAttribute(

        "aria-label",

        State.isSending
            ? "Sending message"
            : "Send message"

    );

}


/* ============================================================
   23. COPY TO CLIPBOARD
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

            const copied = document.execCommand("copy");

            textarea.remove();

            if (!copied) {

                throw new Error("Copy failed.");

            }

        }

        notify("Copied to clipboard.");

    } catch (error) {

        console.error("Copy error:", error);

        notify("Unable to copy text.");

    }

}


/* ============================================================
   24. THEME AND LOGO SWITCHING
   ============================================================ */

function updateThemeLogos(theme) {

    const dark = theme === "dark";

    const logoImages = document.querySelectorAll(

        'img[src*="logo-light.png"], img[src*="logo-dark.png"], img[data-theme-logo]'

    );

    logoImages.forEach(image => {

        const lightPath =
            image.dataset.lightLogo || CONFIG.LOGOS.LIGHT;

        const darkPath =
            image.dataset.darkLogo || CONFIG.LOGOS.DARK;

        image.src = dark ? darkPath : lightPath;

    });

}


function applyTheme(theme) {

    const dark = theme === "dark";

    document.body.classList.toggle("dark-theme", dark);

    try {

        localStorage.setItem(

            CONFIG.STORAGE.THEME,

            dark ? "dark" : "light"

        );

    } catch (error) {

        console.error("Theme storage error:", error);

    }

    updateThemeLogos(dark ? "dark" : "light");

    if (DOM.theme) {

        DOM.theme.setAttribute(

            "aria-label",

            dark
                ? "Switch to light theme"
                : "Switch to dark theme"

        );

    }

    if (DOM.settingsTheme) {

        DOM.settingsTheme.setAttribute(

            "aria-label",

            dark
                ? "Switch to light theme"
                : "Switch to dark theme"

        );

    }

}


function toggleTheme() {

    const dark = document.body.classList.contains(
        "dark-theme"
    );

    applyTheme(dark ? "light" : "dark");

}


function initializeTheme() {

    let saved = "light";

    try {

        saved = localStorage.getItem(
            CONFIG.STORAGE.THEME
        ) || "light";

    } catch (error) {

        console.error(error);

    }

    applyTheme(saved === "dark" ? "dark" : "light");

}


/* ============================================================
   25. MOBILE SIDEBAR
   ============================================================ */

function openSidebar() {

    DOM.sidebar?.classList.add("open");

    DOM.overlay?.classList.add("active");

    document.body.classList.add("sidebar-open");

}


function closeSidebar() {

    DOM.sidebar?.classList.remove("open");

    DOM.overlay?.classList.remove("active");

    document.body.classList.remove("sidebar-open");

}


/* ============================================================
   26. MODALS
   ============================================================ */

function openModal(modal) {

    if (!modal) return;

    modal.hidden = false;

    document.body.classList.add("modal-open");

}


function closeModal(modal) {

    if (!modal) return;

    modal.hidden = true;

    if (!document.querySelector(
        ".modal-backdrop:not([hidden])"
    )) {

        document.body.classList.remove("modal-open");

    }

}


function closeAllModals() {

    document.querySelectorAll(".modal-backdrop").forEach(
        modal => closeModal(modal)
    );

}


/* ============================================================
   27. VOICE INPUT
   ============================================================ */

function initializeVoice() {

    const SpeechRecognition =

        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {

        if (DOM.voice) {

            DOM.voice.disabled = true;

            DOM.voice.title =
                "Voice input is not supported by this browser.";

        }

        return;

    }

    State.recognition = new SpeechRecognition();

    State.recognition.continuous = false;

    State.recognition.interimResults = true;

    State.recognition.lang = "en-US";

    State.recognition.onstart = () => {

        State.isRecording = true;

        DOM.voice?.classList.add("recording");

        notify("Listening...");

    };

    State.recognition.onresult = event => {

        let transcript = "";

        for (

            let i = event.resultIndex;

            i < event.results.length;

            i++

        ) {

            transcript +=
                event.results[i][0].transcript;

        }

        DOM.input.value = transcript;

        updateInputHeight();

        updateSendButton();

    };

    State.recognition.onerror = event => {

        console.error("Voice recognition:", event.error);

        notify("Voice input could not be completed.");

    };

    State.recognition.onend = () => {

        State.isRecording = false;

        DOM.voice?.classList.remove("recording");

    };

}


function toggleVoice() {

    if (!State.recognition) {

        notify("Voice input is not supported.");

        return;

    }

    if (State.isRecording) {

        State.recognition.stop();

    } else {

        try {

            State.recognition.start();

        } catch (error) {

            console.error(error);

            notify("Voice input is already active.");

        }

    }

}


/* ============================================================
   28. INPUT RESIZING
   ============================================================ */

function updateInputHeight() {

    if (!DOM.input) return;

    DOM.input.style.height = "auto";

    DOM.input.style.height =

        Math.min(
            DOM.input.scrollHeight,
            CONFIG.MAX_INPUT_HEIGHT
        ) + "px";

}


/* ============================================================
   29. SEARCH CONVERSATIONS
   ============================================================ */

function searchChats() {

    const query = prompt(
        "Search your conversations:"
    );

    if (query === null) return;

    const value = query.trim().toLowerCase();

    if (!value) return;

    const results = State.chats.filter(chat => {

        return (

            String(chat.title || "")
                .toLowerCase()
                .includes(value) ||

            chat.messages.some(message =>

                String(message.content || "")
                    .toLowerCase()
                    .includes(value)

            )

        );

    });

    if (!results.length) {

        notify("No matching conversations found.");

        return;

    }

    if (results.length === 1) {

        openChat(results[0].id);

        closeSidebar();

        return;

    }

    const choice = results.map((chat, index) =>

        `${index + 1}. ${chat.title}`

    ).join("\n");

    const answer = prompt(

        `Found ${results.length} conversations:\n\n${choice}\n\nEnter a number:`

    );

    const number = Number(answer);

    if (

        Number.isInteger(number) &&
        number >= 1 &&
        number <= results.length

    ) {

        openChat(results[number - 1].id);

        closeSidebar();

    }

}


/* ============================================================
   30. SHARE CONVERSATION
   ============================================================ */

async function shareConversation() {

    const chat = getActiveChat();

    if (!chat || !chat.messages.length) {

        notify("There is no conversation to share.");

        return;

    }

    const transcript = chat.messages.map(message => {

        const role = message.role === "user"
            ? "You"
            : "ChatAUR";

        return (

            `${role}:\n${message.content || "[Image]"}`

        );

    }).join("\n\n--------------------\n\n");

    try {

        if (navigator.share) {

            await navigator.share({

                title: chat.title,

                text: transcript

            });

        } else {

            await copyText(transcript);

        }

    } catch (error) {

        if (error.name !== "AbortError") {

            notify("Unable to share conversation.");

        }

    }

}


/* ============================================================
   31. PWA INSTALLATION
   ============================================================ */

window.addEventListener("beforeinstallprompt", event => {

    event.preventDefault();

    State.installPrompt = event;

    if (DOM.install) {

        DOM.install.disabled = false;

        DOM.install.textContent = "Install";

    }

});


async function installApp() {

    if (!State.installPrompt) {

        notify(
            "Installation is unavailable. Use your browser's Install App option."
        );

        return;

    }

    State.installPrompt.prompt();

    const result = await State.installPrompt.userChoice;

    State.installPrompt = null;

    if (result.outcome === "accepted") {

        notify("ChatAUR installation started.");

    }

}


window.addEventListener("appinstalled", () => {

    notify("ChatAUR installed successfully.");

});


/* ============================================================
   32. MODAL AND TOOL PROMPTS
   ============================================================ */

function insertPrompt(promptText) {

    if (!promptText || !DOM.input) return;

    DOM.input.value = promptText;

    DOM.input.focus();

    updateInputHeight();

    updateSendButton();

    closeAllModals();

}


/* ============================================================
   33. KEYBOARD SHORTCUTS
   ============================================================ */

document.addEventListener("keydown", event => {

    const modifier = event.ctrlKey || event.metaKey;

    if (

        modifier &&
        event.key.toLowerCase() === "k"

    ) {

        event.preventDefault();

        createChat();

    }

    if (

        modifier &&
        event.key.toLowerCase() === "f"

    ) {

        event.preventDefault();

        searchChats();

    }

    if (event.key === "Escape") {

        closeSidebar();

        closeAllModals();

        if (State.isRecording) {

            State.recognition?.stop();

        }

    }

});


/* ============================================================
   34. EVENT LISTENERS
   ============================================================ */

function initializeEvents() {


    // SEND MESSAGE

    DOM.send?.addEventListener("click", () => {

        sendMessage();

    });


    // INPUT

    DOM.input?.addEventListener("input", () => {

        updateInputHeight();

        updateSendButton();

    });


    // ENTER TO SEND

    DOM.input?.addEventListener("keydown", event => {

        if (

            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing

        ) {

            event.preventDefault();

            sendMessage();

        }

    });


    // NEW CHAT

    DOM.newChat?.addEventListener("click", () => {

        createChat();

    });


    // SIDEBAR

    DOM.menu?.addEventListener("click", openSidebar);

    DOM.closeSidebar?.addEventListener("click", closeSidebar);

    DOM.overlay?.addEventListener("click", closeSidebar);


    // THEME

    DOM.theme?.addEventListener("click", toggleTheme);

    DOM.settingsTheme?.addEventListener("click", toggleTheme);


    // ATTACHMENTS

    DOM.attach?.addEventListener("click", () => {

        DOM.fileInput?.click();

    });

    DOM.fileInput?.addEventListener("change", async event => {

        await addFiles(event.target.files);

    });


    // VOICE

    DOM.voice?.addEventListener("click", toggleVoice);


    // SEARCH

    DOM.searchChats?.addEventListener("click", searchChats);


    // SHARE

    DOM.share?.addEventListener("click", shareConversation);


    // TOOLS MODAL

    DOM.tools?.addEventListener("click", () => {

        openModal(DOM.toolsModal);

    });

    DOM.exploreTools?.addEventListener("click", () => {

        openModal(DOM.toolsModal);

    });


    // SETTINGS

    DOM.settings?.addEventListener("click", () => {

        openModal(DOM.settingsModal);

    });


    // PWA

    DOM.install?.addEventListener("click", installApp);


    // MODEL SELECTOR

    DOM.modelSelector?.addEventListener("click", () => {

        DOM.modelDropdown?.classList.toggle("open");

    });


    // MODEL OPTIONS

    document.querySelectorAll(".model-option").forEach(option => {

        option.addEventListener("click", () => {

            document.querySelectorAll(".model-option").forEach(item => {

                item.classList.remove("active");

            });

            option.classList.add("active");

            DOM.modelDropdown?.classList.remove("open");

        });

    });


    // MODAL CLOSE BUTTONS

    document.querySelectorAll("[data-close]").forEach(button => {

        button.addEventListener("click", () => {

            closeModal($(button.dataset.close));

        });

    });


    // CLOSE MODAL BY BACKDROP

    document.querySelectorAll(".modal-backdrop").forEach(modal => {

        modal.addEventListener("click", event => {

            if (event.target === modal) {

                closeModal(modal);

            }

        });

    });


    // PROMPT CARDS

    document.querySelectorAll("[data-prompt]").forEach(button => {

        button.addEventListener("click", () => {

            insertPrompt(button.dataset.prompt || "");

        });

    });


    // PROFILE

    DOM.profile?.addEventListener("click", () => {

        notify("ChatAUR Free Plan");

    });


    // ONLINE / OFFLINE

    window.addEventListener("online", () => {

        setConnection(true);

        notify("Connection restored.");

    });

    window.addEventListener("offline", () => {

        setConnection(false);

        notify("You are offline.");

    });


    // CLOSE MODEL DROPDOWN

    document.addEventListener("click", event => {

        if (

            !event.target.closest(".model-selector-wrapper")

        ) {

            DOM.modelDropdown?.classList.remove("open");

        }

    });


    // DRAG AND DROP ATTACHMENTS

    if (DOM.chatArea) {

        DOM.chatArea.addEventListener("dragover", event => {

            event.preventDefault();

        });

        DOM.chatArea.addEventListener("drop", async event => {

            event.preventDefault();

            await addFiles(event.dataTransfer.files);

        });

    }

}


/* ============================================================
   35. APPLICATION INITIALIZATION
   ============================================================ */

function initializeChatAUR() {

    initializeTheme();

    initializeVoice();

    initializeEvents();

    loadChats();

    renderAttachments();

    updateSendButton();

    setConnection(navigator.onLine);

    console.info(

        `${CONFIG.APP_NAME} v${CONFIG.VERSION} initialized successfully.`

    );

}


if (document.readyState === "loading") {

    document.addEventListener(

        "DOMContentLoaded",

        initializeChatAUR,

        { once: true }

    );

} else {

    initializeChatAUR();

}


/* ============================================================
   END OF CHATAUR PREMIUM FRONTEND ENGINE
   Developed by AUR Digital
   Version 6.0.0
   ============================================================ */
