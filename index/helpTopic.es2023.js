/**
 * 說明的主題字：段落開頭粗體的「這是什麼」「什麼時候用 (…)」「怎麼用」「每一行怎麼看」「注意」，加 class help-topic
 * (紫色，同經文的小標 --title1-fg；css 在 fhl.css)。IntroHelp 與信望愛資源 (Resources) 共用。不 import 任何東西
 */
export const HELP_TOPIC_RE = /^(這是什麼|什麼時候用.*|怎麼用|每一行怎麼看|注意)$/

/**
 * @param {string} html 段落是 `<p><strong>…</strong>` (markdown-it) 或 `<p><b>…</b>` (Resources 自己轉的)
 * @returns {string}
 */
export function markHelpTopics(html) {
    return html.replace(/<p><(strong|b)>([^<]+)<\/\1>/g, (all, tag, text) => HELP_TOPIC_RE.test(text.trim()) ? `<p><${tag} class="help-topic">${text}</${tag}>` : all)
}
