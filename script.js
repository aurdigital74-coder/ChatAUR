
/* ================================================================
   ChatAUR — PREMIUM AI WORKSPACE
   Version: 7.0.0
   Developed by AUR Digital

   FRONTEND ENGINE
   - ChatGPT-inspired conversation experience
   - Persistent conversations
   - New / Rename / Delete / Search
   - Edit and regenerate messages
   - Copy / Like / Dislike
   - Image generation
   - Image understanding
   - Text, CSV and Markdown attachments
   - Voice input
   - Light / Dark theme
   - Automatic theme logo switching
   - Mobile sidebar
   - Responsive interactions
   - Conversation sharing
   - PWA installation
   - Keyboard shortcuts
   - Request cancellation
   - Safe message rendering
   - Robust local storage
   - Error handling

   BACKEND
   Cloudflare Workers AI

   API
   POST /api/chat
   POST /api/image
   GET  /api/health

   ================================================================ */

"use strict";


/* ================================================================
   01. CONFIGURATION
   ================================================================ */

const CONFIG = Object.freeze({

    APP_NAME: "ChatAUR",

    VERSION: "7.0.0",

    API_BASE:
        "https://chataur-ai.mushtarcontracting.workers.dev",

    API_CHAT:
        "https://chataur-ai.mushtarcontracting.workers.dev/api/chat",

    API_IMAGE:
        "https://chataur-ai.mushtarcontracting.workers.dev/api/image",

    API_HEALTH:
        "https://chataur-ai.mushtarcontracting.workers.dev/api/health",

    STORAGE: {
        CHATS: "chataur_conversations",
        ACTIVE: "chataur_active_chat",
        THEME: "chataur_theme"
    },

    MAX_MESSAGE_LENGTH: 12000,

    MAX_FILES: 4,

    MAX_IMAGE_SIZE: 4 * 1024 * 1024,

    MAX_TEXT_SIZE: 200 * 1024,

    MAX_HISTORY: 16,

    REQUEST_TIMEOUT: 120000,

    MAX_INPUT_HEIGHT: 220,

    MAX_TITLE_LENGTH: 80,

    SERVICE_WORKER: "./service-worker.js",

    LOGOS: {
        LIGHT: "./logo.jpg",
        DARK: "./logo.jpg"
    },

    SUPPORTED_TEXT_EXTENSIONS: [
        "txt",
        "csv",
        "md"
    ],

    SUPPORTED_IMAGE_TYPES: [
        "image/png",
        "image/jpeg",
        "image/webp",
        "image/gif"
    ]

});


/* ================================================================
   02. DOM HELPERS
   ================================================================ */

const $ = selector => document.querySelector(selector);

const $$ = selector => [
    ...document.querySelectorAll(selector)
];

const byId = id => document.getElementById(id);


const DOM = {

    sidebar: byId("sidebar"),
    overlay: byId("sidebarOverlay"),

    menu: byId("menuBtn"),
    closeSidebar: byId("closeSidebar"),

    newChat: byId("newChatBtn"),
    search: byId("searchChatsBtn"),

    history: byId("chatHistory"),
    emptyHistory: byId("emptyHistory"),

    welcome: byId("welcomeScreen"),
    messages: byId("messagesContainer"),
    chatArea: byId("chatArea"),

    input: byId("messageInput"),
    send: byId("sendBtn"),

    theme: byId("themeToggle"),
    settingsTheme: byId("settingsThemeBtn"),

    tools: byId("toolsBtn"),
    exploreTools: byId("exploreToolsBtn"),

    toolsModal: byId("toolsModal"),
    settingsModal: byId("settingsModal"),

    settings: byId("settingsBtn"),

    model: byId("modelSelector"),
    modelDropdown: byId("modelDropdown"),

    attach: byId("attachBtn"),
    fileInput: byId("fileInput"),
    preview: byId("attachmentPreview"),

    voice: byId("voiceBtn"),
    share: byId("shareBtn"),

    install: byId("settingsInstallBtn"),

    profile: byId("profileBtn"),

    connection: byId("connectionStatus"),

    status: byId("statusMessage")

};


/* ================================================================
   03. APPLICATION STATE
   ================================================================ */

const State = {

    chats: [],

    activeChatId: null,

    attachments: [],

    isSending: false,

    isRecording: false,

    recognition: null,

    abortController: null,

    requestId: 0,

    pendingEdit: null,

    lastRequest: null,

    installPrompt: null,

    imageMode: false,

    selectedModel: null,

    searchQuery: "",

    initialized: false,

    currentRequestChatId: null

};


/* ================================================================
   04. ICON SYSTEM
   ================================================================ */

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
        <path d="m15 18-1-4h5.7a2 2 0 0 0 2-2.3l-1.3-8a2 2 0 0 0-2-1.7H7v12l4.2 7a2.2 2.2 0 0 0 3.8-2.9Z"/>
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

    const span = document.createElement("span");

    span.className = "action-icon";

    span.innerHTML = ICONS[name] || "";

    return span;

}


/* ================================================================
   05. UTILITIES
   ================================================================ */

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

    return String(value ?? "").replace(
        /[&<>"']/g,
        char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]
    );

}


function notify(message) {

    if (!DOM.status) return;

    DOM.status.textContent = "";

    requestAnimationFrame(() => {

        DOM.status.textContent = String(message);

    });

}


function safeStorageRead(key, fallback) {

    try {

        const value = localStorage.getItem(key);

        return value ? JSON.parse(value) : fallback;

    } catch (error) {

        console.warn("ChatAUR storage read:", error);

        return fallback;

    }

}


function safeStorageWrite(key, value) {

    try {

        localStorage.setItem(key, value);

        return true;

    } catch (error) {

        console.error("ChatAUR storage write:", error);

        notify("Browser storage is full or unavailable.");

        return false;

    }

}


function getActiveChat() {

    return State.chats.find(
        chat => chat.id === State.activeChatId
    ) || null;

}


function scrollToBottom() {

    requestAnimationFrame(() => {

        if (!DOM.chatArea) return;

        DOM.chatArea.scrollTo({

            top: DOM.chatArea.scrollHeight,

            behavior: "smooth"

        });

    });

}


function setConnection(online) {

    if (!DOM.connection) return;

    DOM.connection.classList.toggle(
        "offline",
        !online
    );

    const label = DOM.connection.querySelector(
        ".connection-label"
    );

    if (label) {

        label.textContent = online
            ? "AI Assistant"
            : "Connection unavailable";

    }

}


/* ================================================================
   06. CHAT STORAGE
   ================================================================ */

function normalizeChat(chat) {

    if (
        !chat ||
        typeof chat.id !== "string" ||
        !Array.isArray(chat.messages)
    ) {

        return null;

    }

    const messages = chat.messages
        .filter(message =>

            message &&
            typeof message.id === "string" &&
            ["user", "assistant"].includes(message.role)

        )
        .map(message => ({

            id: message.id,

            role: message.role,

            content: String(message.content || ""),

            timestamp: Number(message.timestamp) || now(),

            feedback: message.feedback || null,

            image: message.image || null

        }));

    return {

        id: chat.id,

        title: String(chat.title || "New conversation"),

        createdAt: Number(chat.createdAt) || now(),

        updatedAt: Number(chat.updatedAt) || now(),

        messages

    };

}


function loadChats() {

    const saved = safeStorageRead(
        CONFIG.STORAGE.CHATS,
        []
    );

    State.chats = Array.isArray(saved)

        ? saved.map(normalizeChat).filter(Boolean)

        : [];

    try {

        State.activeChatId =
            localStorage.getItem(CONFIG.STORAGE.ACTIVE);

    } catch {

        State.activeChatId = null;

    }

    if (!getActiveChat()) {

        State.activeChatId = null;

    }

    renderHistory();

    if (State.activeChatId) {

        openChat(State.activeChatId, false);

    } else {

        showWelcome();

    }

}


function saveStorage() {

    try {

        // Avoid storing huge generated image data in localStorage.
        // Conversation text and metadata remain persistent.

        const compact = State.chats.map(chat => ({

            ...chat,

            messages: chat.messages.map(message => {

                const copy = { ...message };

                if (
                    typeof copy.image === "string" &&
                    copy.image.startsWith("data:")
                ) {

                    delete copy.image;

                    copy.imageUnavailable = true;

                }

                return copy;

            })

        }));

        localStorage.setItem(
            CONFIG.STORAGE.CHATS,
            JSON.stringify(compact)
        );

        localStorage.setItem(
            CONFIG.STORAGE.ACTIVE,
            State.activeChatId || ""
        );

        return true;

    } catch (error) {

        console.error("ChatAUR save error:", error);

        notify("Unable to save chat history.");

        return false;

    }

}


/* ================================================================
   07. CHAT MANAGEMENT
   ================================================================ */

function createChat() {

    if (State.isSending) {

        notify("Please wait for the current response.");

        return null;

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

    clearAttachments();

    if (DOM.input) {

        DOM.input.value = "";

        DOM.input.style.height = "auto";

        DOM.input.focus();

    }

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

    if (!chat) return;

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

    const value = prompt(
        "Enter a new conversation name:",
        chat.title
    );

    if (value === null) return;

    const title = value.trim();

    if (!title) {

        notify("Conversation name cannot be empty.");

        return;

    }

    chat.title = title.slice(
        0,
        CONFIG.MAX_TITLE_LENGTH
    );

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

        if (
            State.isSending &&
            State.currentRequestChatId === id
        ) {

            cancelRequest();

        }

        showWelcome();

    }

    saveStorage();

    renderHistory();

    notify("Conversation deleted.");

}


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


/* ================================================================
   08. SIDEBAR HISTORY
   ================================================================ */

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

    if (!DOM.history) return;

    DOM.history.innerHTML = "";

    if (!State.chats.length) {

        const empty = document.createElement("div");

        empty.className = "empty-history";

        empty.textContent =
            "Your conversations will appear here.";

        DOM.history.appendChild(empty);

        return;

    }

    const fragment = document.createDocumentFragment();

    State.chats.forEach(chat => {

        const item = document.createElement("div");

        item.className = "history-item";

        item.classList.toggle(
            "active",
            chat.id === State.activeChatId
        );

        item.dataset.chatId = chat.id;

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

            if (State.isSending) {

                notify("Please wait for the current response.");

                return;

            }

            openChat(chat.id);

            closeSidebar();

        });

        item.append(title, actions);

        fragment.appendChild(item);

    });

    DOM.history.appendChild(fragment);

}


/* ================================================================
   09. WELCOME AND CHAT VIEW
   ================================================================ */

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


function openChat(id, shouldScroll = true) {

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

    if (shouldScroll) {

        scrollToBottom();

    }

}


/* ================================================================
   10. SAFE MESSAGE RENDERING
   ================================================================ */

function appendFormattedText(container, content) {

    const text = String(content || "");

    const parts = text.split(
        /```([\w-]*)\n?([\s\S]*?)```/g
    );

    for (let i = 0; i < parts.length; i += 3) {

        const ordinary = parts[i];

        if (ordinary) {

            const block = document.createElement("div");

            block.className = "message-text";

            block.textContent = ordinary;

            container.appendChild(block);

        }

        if (i + 1 < parts.length) {

            const pre = document.createElement("pre");

            const code = document.createElement("code");

            code.className = parts[i + 1] || "";

            code.textContent = parts[i + 2] || "";

            pre.appendChild(code);

            container.appendChild(pre);

        }

    }

}


function renderMessage(message, animate = true) {

    if (!DOM.messages) return null;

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

        image.decoding = "async";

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

    if (message.imageUnavailable) {

        const notice = document.createElement("p");

        notice.className = "image-unavailable";

        notice.textContent =
            "This generated image was not saved in browser storage.";

        content.appendChild(notice);

    }

    if (message.content) {

        appendFormattedText(content, message.content);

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


/* ================================================================
   11. MESSAGE ACTIONS
   ================================================================ */

function makeActionButton(
    icon,
    title,
    callback,
    extraClass = ""
) {

    const button = document.createElement("button");

    button.type = "button";

    button.className =
        `message-action-btn ${extraClass}`.trim();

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
                () => copyText(message.content)
            )

        );

    }

    if (message.role === "assistant") {

        actions.appendChild(

            makeActionButton(
                "copy",
                "Copy response",
                () => copyText(message.content)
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


/* ================================================================
   12. TYPING INDICATOR
   ================================================================ */

function showTyping() {

    hideTyping();

    if (!DOM.messages) return;

    const wrapper = document.createElement("div");

    wrapper.className = "message assistant typing-message";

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

    byId("typingIndicator")?.remove();

}


/* ================================================================
   13. FILE READING
   ================================================================ */

function readFileAsDataURL(file) {

    return new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);

        reader.onerror = () => reject(
            new Error("Unable to read image.")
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
            new Error("Unable to read document.")
        );

        reader.readAsText(file);

    });

}


/* ================================================================
   14. ATTACHMENTS
   ================================================================ */

async function addFiles(files) {

    const selected = Array.from(files || []);

    for (const file of selected) {

        if (State.attachments.length >= CONFIG.MAX_FILES) {

            notify(
                `Maximum ${CONFIG.MAX_FILES} attachments allowed.`
            );

            break;

        }

        if (file.size > CONFIG.MAX_IMAGE_SIZE) {

            notify(`${file.name} exceeds the 4 MB limit.`);

            continue;

        }

        const extension = file.name
            .split(".")
            .pop()
            .toLowerCase();

        const isImage =
            CONFIG.SUPPORTED_IMAGE_TYPES.includes(file.type);

        const isText =
            CONFIG.SUPPORTED_TEXT_EXTENSIONS.includes(extension);

        if (!isImage && !isText) {

            notify(
                `${file.name}: This file format is not supported.`
            );

            continue;

        }

        if (isText && file.size > CONFIG.MAX_TEXT_SIZE) {

            notify(
                `${file.name} exceeds the text file size limit.`
            );

            continue;

        }

        try {

            const attachment = {

                id: createId(),

                name: file.name,

                type: file.type || "text/plain",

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

    if (!DOM.preview) return;

    DOM.preview.innerHTML = "";

    DOM.preview.hidden =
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

        DOM.preview.appendChild(item);

    });

}


function prepareAttachments() {

    return State.attachments.map(file => ({

        name: file.name,

        type: file.type,

        data: file.data,

        text: file.text

    }));

}


function clearAttachments() {

    State.attachments = [];

    renderAttachments();

    if (DOM.fileInput) {

        DOM.fileInput.value = "";

    }

}


/* ================================================================
   15. API REQUEST ENGINE
   ================================================================ */

async function apiRequest(url, payload, options = {}) {

    const controller = new AbortController();

    State.abortController = controller;

    const timeout = setTimeout(

        () => controller.abort(),

        CONFIG.REQUEST_TIMEOUT

    );

    try {

        const response = await fetch(url, {

            method: "POST",

            headers: {

                "Content-Type": "application/json"

            },

            body: JSON.stringify(payload),

            signal: controller.signal,

            cache: "no-store"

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
                "Request cancelled or timed out."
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


async function requestAI(message, attachments = [], history = []) {

    return apiRequest(

        CONFIG.API_CHAT,

        {

            message,

            attachments,

            history,

            autoImage: true

        }

    );

}


async function requestImage(prompt) {

    return apiRequest(

        CONFIG.API_IMAGE,

        {

            prompt

        }

    );

}


/* ================================================================
   16. CONVERSATION HISTORY BUILDER
   ================================================================ */

function buildHistory(chat, limit = CONFIG.MAX_HISTORY) {

    if (!chat) return [];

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


/* ================================================================
   17. SEND MESSAGE
   ================================================================ */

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

    if (!chat) return;

    const outgoingFiles = prepareAttachments();

    const outgoingMessage = message ||
        "Please analyze the attached file.";

    /* COMMIT EDIT */

    if (State.pendingEdit) {

        const pending = State.pendingEdit;

        if (pending.chatId === chat.id) {

            const index = chat.messages.findIndex(
                item => item.id === pending.messageId
            );

            if (index >= 0) {

                chat.messages = chat.messages.slice(0, index);

            }

        }

        State.pendingEdit = null;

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

    State.currentRequestChatId = chatId;

    updateSendButton();

    showTyping();

    try {

        const result = await requestAI(

            outgoingMessage,

            outgoingFiles,

            history

        );

        if (requestNumber !== State.requestId) return;

        hideTyping();

        const activeChat = State.chats.find(
            item => item.id === chatId
        );

        if (!activeChat) return;

        if (result.type === "image" && result.image) {

            addMessageToChat(

                activeChat,

                "assistant",

                result.reply || "Your image has been generated.",

                {

                    image: result.image

                }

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

        if (requestNumber !== State.requestId) return;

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

            State.currentRequestChatId = null;

            hideTyping();

            updateSendButton();

        }

        if (State.activeChatId === chatId) {

            DOM.input?.focus();

        }

    }

}


/* ================================================================
   18. IMAGE GENERATION MODE
   ================================================================ */

async function generateImageFromPrompt(prompt) {

    if (State.isSending) return;

    const cleanPrompt = String(prompt || "").trim();

    if (!cleanPrompt) {

        notify("Please enter an image description.");

        return;

    }

    let chat = getActiveChat();

    if (!chat) {

        chat = createChat();

    }

    if (!chat) return;

    const chatId = chat.id;

    const requestNumber = ++State.requestId;

    addMessageToChat(
        chat,
        "user",
        cleanPrompt
    );

    State.lastRequest = {

        message: cleanPrompt,

        attachments: [],

        chatId,

        imageMode: true

    };

    State.isSending = true;

    State.currentRequestChatId = chatId;

    updateSendButton();

    showTyping();

    try {

        const result = await requestImage(cleanPrompt);

        if (requestNumber !== State.requestId) return;

        hideTyping();

        const activeChat = State.chats.find(
            item => item.id === chatId
        );

        if (!activeChat) return;

        if (!result.image) {

            throw new Error("No image was returned.");

        }

        addMessageToChat(

            activeChat,

            "assistant",

            result.reply || "Your image has been generated.",

            {

                image: result.image

            }

        );

        notify("Image generated successfully.");

    } catch (error) {

        if (requestNumber !== State.requestId) return;

        hideTyping();

        const activeChat = State.chats.find(
            item => item.id === chatId
        );

        if (activeChat) {

            addMessageToChat(

                activeChat,

                "assistant",

                `Image generation failed.\n\n${error.message}`

            );

        }

        notify(error.message);

    } finally {

        if (requestNumber === State.requestId) {

            State.isSending = false;

            State.currentRequestChatId = null;

            hideTyping();

            updateSendButton();

        }

    }

}


/* ================================================================
   19. REGENERATE RESPONSE
   ================================================================ */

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

    const chatId = chat.id;

    const requestNumber = ++State.requestId;

    chat.messages = chat.messages.slice(0, userIndex + 1);

    updateChat(chat);

    openChat(chatId);

    State.isSending = true;

    State.currentRequestChatId = chatId;

    updateSendButton();

    showTyping();

    try {

        const result = await requestAI(

            prompt,

            [],

            history

        );

        if (requestNumber !== State.requestId) return;

        hideTyping();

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

        if (requestNumber !== State.requestId) return;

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

            State.currentRequestChatId = null;

            hideTyping();

            updateSendButton();

        }

    }

}


/* ================================================================
   20. EDIT MESSAGE
   ================================================================ */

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

    if (!DOM.input) return;

    DOM.input.value = message.content
        .replace(/\n\nAttached: .+$/s, "");

    DOM.input.focus();

    updateInputHeight();

    updateSendButton();

    notify("Edit your message and send it again.");

}


/* ================================================================
   21. FEEDBACK
   ================================================================ */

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

    const wrapper = DOM.messages?.querySelector(
        `[data-message-id="${CSS.escape(id)}"]`
    );

    if (!wrapper) return;

    const buttons = wrapper.querySelectorAll(
        ".feedback-btn"
    );

    buttons.forEach(button => {

        const isLike =
            button.getAttribute("aria-label") === "Good response";

        button.classList.toggle(
            "selected",
            message.feedback === (isLike ? "like" : "dislike")
        );

    });

    notify("Thanks for your feedback.");

}


/* ================================================================
   22. SEND BUTTON
   ================================================================ */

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


/* ================================================================
   23. CLIPBOARD
   ================================================================ */

async function copyText(text) {

    try {

        if (
            navigator.clipboard &&
            window.isSecureContext
        ) {

            await navigator.clipboard.writeText(
                String(text || "")
            );

        } else {

            const textarea =
                document.createElement("textarea");

            textarea.value = String(text || "");

            textarea.style.position = "fixed";

            textarea.style.opacity = "0";

            document.body.appendChild(textarea);

            textarea.select();

            const copied =
                document.execCommand("copy");

            textarea.remove();

            if (!copied) {

                throw new Error("Copy failed.");

            }

        }

        notify("Copied to clipboard.");

    } catch (error) {

        console.error(error);

        notify("Unable to copy text.");

    }

}


/* ================================================================
   24. THEME MANAGEMENT
   ================================================================ */

function updateThemeLogos(theme) {

    const dark = theme === "dark";

    const images = $$(
        'img[data-theme-logo], img[src*="logo-light"], img[src*="logo-dark"]'
    );

    images.forEach(image => {

        const light =
            image.dataset.lightLogo ||
            CONFIG.LOGOS.LIGHT;

        const darkLogo =
            image.dataset.darkLogo ||
            CONFIG.LOGOS.DARK;

        image.src = dark ? darkLogo : light;

    });

}


function applyTheme(theme) {

    const dark = theme === "dark";

    document.body.classList.toggle(
        "dark-theme",
        dark
    );

    document.documentElement.style.colorScheme =
        dark ? "dark" : "light";

    safeStorageWrite(
        CONFIG.STORAGE.THEME,
        dark ? "dark" : "light"
    );

    updateThemeLogos(dark ? "dark" : "light");

    const label = dark
        ? "Switch to light theme"
        : "Switch to dark theme";

    DOM.theme?.setAttribute("aria-label", label);

    DOM.settingsTheme?.setAttribute("aria-label", label);

}


function toggleTheme() {

    const dark =
        document.body.classList.contains("dark-theme");

    applyTheme(dark ? "light" : "dark");

}


function initializeTheme() {

    let saved = "light";

    try {

        saved = localStorage.getItem(
            CONFIG.STORAGE.THEME
        ) || "light";

    } catch {

        saved = "light";

    }

    applyTheme(saved === "dark" ? "dark" : "light");

}


/* ================================================================
   25. SIDEBAR
   ================================================================ */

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


/* ================================================================
   26. MODALS
   ================================================================ */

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

    $$(".modal-backdrop").forEach(modal => {

        closeModal(modal);

    });

}


/* ================================================================
   27. VOICE INPUT
   ================================================================ */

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

        if (DOM.input) {

            DOM.input.value = transcript;

            updateInputHeight();

            updateSendButton();

        }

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

        return;

    }

    try {

        State.recognition.start();

    } catch (error) {

        console.error(error);

        notify("Voice input is already active.");

    }

}


/* ================================================================
   28. INPUT RESIZING
   ================================================================ */

function updateInputHeight() {

    if (!DOM.input) return;

    DOM.input.style.height = "auto";

    DOM.input.style.height = Math.min(

        DOM.input.scrollHeight,

        CONFIG.MAX_INPUT_HEIGHT

    ) + "px";

}


/* ================================================================
   29. SEARCH CONVERSATIONS
   ================================================================ */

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

    const choices = results.map((chat, index) =>

        `${index + 1}. ${chat.title}`

    ).join("\n");

    const answer = prompt(

        `Found ${results.length} conversations:\n\n${choices}\n\nEnter a number:`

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


/* ================================================================
   30. SHARE CONVERSATION
   ================================================================ */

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


/* ================================================================
   31. PWA INSTALLATION
   ================================================================ */

window.addEventListener(
    "beforeinstallprompt",
    event => {

        event.preventDefault();

        State.installPrompt = event;

        if (DOM.install) {

            DOM.install.disabled = false;

            DOM.install.textContent = "Install";

        }

    }
);


async function installApp() {

    if (!State.installPrompt) {

        notify(
            "Use your browser's Install App option to install ChatAUR."
        );

        return;

    }

    try {

        State.installPrompt.prompt();

        const result =
            await State.installPrompt.userChoice;

        State.installPrompt = null;

        if (result.outcome === "accepted") {

            notify("ChatAUR installation started.");

        } else {

            notify("Installation was cancelled.");

        }

    } catch (error) {

        console.error(error);

        notify("Unable to start installation.");

    }

}


window.addEventListener("appinstalled", () => {

    notify("ChatAUR installed successfully.");

});


/* ================================================================
   32. PROMPT INSERTION
   ================================================================ */

function insertPrompt(promptText) {

    if (!promptText || !DOM.input) return;

    DOM.input.value = promptText;

    DOM.input.focus();

    updateInputHeight();

    updateSendButton();

    closeAllModals();

}


/* ================================================================
   33. MODEL SELECTOR
   ================================================================ */

function initializeModelSelector() {

    if (!DOM.model || !DOM.modelDropdown) return;

    DOM.model.addEventListener("click", event => {

        event.stopPropagation();

        DOM.modelDropdown.classList.toggle("open");

    });

    $$(".model-option").forEach(option => {

        option.addEventListener("click", () => {

            $$(".model-option").forEach(item => {

                item.classList.remove("active");

            });

            option.classList.add("active");

            State.selectedModel =
                option.dataset.model || null;

            DOM.modelDropdown.classList.remove("open");

            notify("Model selection updated.");

        });

    });

}


/* ================================================================
   34. REQUEST CANCELLATION
   ================================================================ */

function cancelRequest() {

    if (State.abortController) {

        State.abortController.abort();

    }

    State.requestId++;

    State.abortController = null;

    State.isSending = false;

    State.currentRequestChatId = null;

    hideTyping();

    updateSendButton();

    notify("Request cancelled.");

}


/* ================================================================
   35. KEYBOARD SHORTCUTS
   ================================================================ */

document.addEventListener("keydown", event => {

    const modifier =
        event.ctrlKey || event.metaKey;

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

        DOM.modelDropdown?.classList.remove("open");

        if (State.isRecording) {

            State.recognition?.stop();

        }

    }

});


/* ================================================================
   36. EVENT LISTENERS
   ================================================================ */

function initializeEvents() {

    /* SEND */

    DOM.send?.addEventListener("click", () => {

        sendMessage();

    });


    /* INPUT */

    DOM.input?.addEventListener("input", () => {

        updateInputHeight();

        updateSendButton();

    });


    /* ENTER TO SEND */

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


    /* NEW CHAT */

    DOM.newChat?.addEventListener("click", () => {

        createChat();

    });


    /* SIDEBAR */

    DOM.menu?.addEventListener("click", openSidebar);

    DOM.closeSidebar?.addEventListener(
        "click",
        closeSidebar
    );

    DOM.overlay?.addEventListener(
        "click",
        closeSidebar
    );


    /* THEME */

    DOM.theme?.addEventListener(
        "click",
        toggleTheme
    );

    DOM.settingsTheme?.addEventListener(
        "click",
        toggleTheme
    );


    /* ATTACHMENTS */

    DOM.attach?.addEventListener("click", () => {

        DOM.fileInput?.click();

    });

    DOM.fileInput?.addEventListener(
        "change",
        async event => {

            await addFiles(event.target.files);

            event.target.value = "";

        }
    );


    /* VOICE */

    DOM.voice?.addEventListener(
        "click",
        toggleVoice
    );


    /* SEARCH */

    DOM.search?.addEventListener(
        "click",
        searchChats
    );


    /* SHARE */

    DOM.share?.addEventListener(
        "click",
        shareConversation
    );


    /* TOOLS */

    DOM.tools?.addEventListener("click", () => {

        openModal(DOM.toolsModal);

    });

    DOM.exploreTools?.addEventListener("click", () => {

        openModal(DOM.toolsModal);

    });


    /* SETTINGS */

    DOM.settings?.addEventListener("click", () => {

        openModal(DOM.settingsModal);

    });


    /* INSTALL */

    DOM.install?.addEventListener(
        "click",
        installApp
    );


    /* MODEL */

    initializeModelSelector();


    /* MODAL CLOSE */

    $$("[data-close]").forEach(button => {

        button.addEventListener("click", () => {

            closeModal(
                byId(button.dataset.close)
            );

        });

    });


    /* BACKDROP */

    $$(".modal-backdrop").forEach(modal => {

        modal.addEventListener("click", event => {

            if (event.target === modal) {

                closeModal(modal);

            }

        });

    });


    /* PROMPT CARDS */

    $$("[data-prompt]").forEach(button => {

        button.addEventListener("click", () => {

            insertPrompt(
                button.dataset.prompt || ""
            );

        });

    });


    /* PROFILE */

    DOM.profile?.addEventListener("click", () => {

        notify("ChatAUR Free Plan");

    });


    /* CONNECTION */

    window.addEventListener("online", () => {

        setConnection(true);

        notify("Connection restored.");

    });

    window.addEventListener("offline", () => {

        setConnection(false);

        notify("You are offline.");

    });


    /* CLOSE DROPDOWN */

    document.addEventListener("click", event => {

        if (
            !event.target.closest(".model-selector-wrapper")
        ) {

            DOM.modelDropdown?.classList.remove("open");

        }

    });


    /* DRAG AND DROP */

    if (DOM.chatArea) {

        DOM.chatArea.addEventListener("dragover", event => {

            event.preventDefault();

        });

        DOM.chatArea.addEventListener(
            "drop",
            async event => {

                event.preventDefault();

                await addFiles(event.dataTransfer.files);

            }
        );

    }

}


/* ================================================================
   37. SERVICE WORKER
   ================================================================ */

async function registerServiceWorker() {

    if (!("serviceWorker" in navigator)) return;

    if (
        location.protocol !== "https:" &&
        location.hostname !== "localhost"
    ) {

        return;

    }

    try {

        await navigator.serviceWorker.register(
            CONFIG.SERVICE_WORKER,
            {
                scope: "./"
            }
        );

        console.info("ChatAUR service worker registered.");

    } catch (error) {

        console.warn(
            "ChatAUR service worker registration failed:",
            error
        );

    }

}


/* ================================================================
   38. HEALTH CHECK
   ================================================================ */

async function checkAPIHealth() {

    try {

        const response = await fetch(
            CONFIG.API_HEALTH,
            {
                method: "GET",
                cache: "no-store"
            }
        );

        if (!response.ok) {

            setConnection(false);

            return false;

        }

        const data = await response.json();

        const online =
            data.success &&
            data.status === "ready";

        setConnection(online);

        return online;

    } catch (error) {

        console.warn("ChatAUR health check:", error);

        setConnection(false);

        return false;

    }

}


/* ================================================================
   39. APPLICATION INITIALIZATION
   ================================================================ */

function initializeChatAUR() {

    if (State.initialized) return;

    State.initialized = true;

    try {

        initializeTheme();

        initializeVoice();

        initializeEvents();

        loadChats();

        renderAttachments();

        updateSendButton();

        setConnection(navigator.onLine);

        registerServiceWorker();

        // Non-blocking health check.
        checkAPIHealth();

        console.info(

            `${CONFIG.APP_NAME} v${CONFIG.VERSION} initialized successfully.`

        );

    } catch (error) {

        console.error(
            "ChatAUR initialization failed:",
            error
        );

        notify(
            "ChatAUR encountered an initialization error."
        );

    }

}


/* ================================================================
   40. START APPLICATION
   ================================================================ */

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initializeChatAUR,
        { once: true }
    );

} else {

    initializeChatAUR();

}


/* ================================================================
   END OF CHATAUR PREMIUM FRONTEND ENGINE

   Developed by AUR Digital
   Version 7.0.0

   ================================================================ */

/* ============================================================
   ChatAUR — SERVICE WORKER REGISTRATION
   ============================================================ */

if ("serviceWorker" in navigator) {

    window.addEventListener("load", async () => {

        try {

            const registration =
                await navigator.serviceWorker.register(
                    "./service-worker.js",
                    {
                        scope: "./"
                    }
                );

            console.info(
                "ChatAUR Service Worker registered:",
                registration.scope
            );

            registration.update().catch(() => {});

        } catch (error) {

            console.error(
                "ChatAUR Service Worker registration failed:",
                error
            );

        }

    });

}
