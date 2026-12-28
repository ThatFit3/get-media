import init, {classify_response} from "./pkg/get_media.js"
const ready = init();

async function addItem(tabId, item) {
    if (tabId < 0) return
    const key = `tab:${tabId}`
    const store = await chrome.storage.session.get(key)
    const items = store[key] ?? []
    if (items.some(i => i.url === item.url)) return
    items.push(item)
    console.log("SAVED" , item.filename, "total", items.length)
    await chrome.storage.session.set({ [key]: items })
    chrome.action.setBadgeText({ tabId, text: String(items.length) })
}

chrome.webRequest.onHeadersReceived.addListener(
    async (d) => {
        await ready
        console.log("at least we got here")
        const h = (name) => 
            d.responseHeaders?.find(x => x.name.toLowerCase() === name)?.value ?? ""
        const ct = h("content-type")
        const len = parseFloat(h('content-length'))
        const item = classify_response(d.url, h('content-type'), isNaN(len) ? undefined : len)
        if (ct.startsWith("video/") || ct.startsWith("audio/") || item){
            console.log("MEDIA?", d.type, ct, len, d.url.slice(0,80), "->", item )
        }
        if (item) addItem(d.tabId, item)
    },
    { urls: ['<all_urls>'], types: ['media' , 'xmlhttprequest', 'other'] },
    ['responseHeaders']
)

chrome.runtime.onMessage.addListener((msg,sender,reply) => {
    if (msg.type === "media" && sender.tab) {
        addItem(sender.tab.id, msg.item)
    }else if (msg.type === 'list'){
        const key = `tab:${msg.tabId}`
        chrome.storage.session.get(key).then(s => reply(s[key] ?? []))
        return true
    }else if (msg.type === "download"){
        chrome.downloads.download({ url: msg.item.url, filename: msg.item.filename })
    }else if (msg.type === "ytdl-video") {  // yt video download (mp4)
        chrome.action.setBadgeText({ tabId: msg.tabId, text: "..." })
        browser.runtime
            .sendNativeMessage("get_media_host", { type: "download-mp4", url: msg.url })
            .then((res) => {
                console.log("ytdl result:", res)
                chrome.action.setBadgeText({ tabId: msg.tabId, text: res.ok ? "ok (mp4)": "nay (mp3)" })
            }).catch((e) => {
                console.error("native host error", e)
                chrome.action.setBadgeText({ tabId: msg.tabId, text: "panic" })
            })
    }else if (msg.type === "ytdl-audio") { // yt audio download (mp3)
        chrome.action.setBadgeText({ tabId: msg.tabId, text: "..." })
        browser.runtime
            .sendNativeMessage("get_media_host", { type: "download-mp3", url: msg.url })
            .then((res) => {
                console.log("ytdl result:", res)
                chrome.action.setBadgeText({ tabId: msg.tabId, text: res.ok ? "ok (mp3)": "nay (mp3)" })
            }).catch((e) => {
                console.error("native host error", e)
                chrome.action.setBadgeText({ tabId: msg.tabId, text: "panic" })
            })
    }
})

// chrome.webNavigation?.onCommitted?.addListener(() => {})
chrome.tabs.onUpdated.addListener((tabId, info) => {
    if (info.status === 'loading' && info.url){
        chrome.storage.session.remove(`tab${tabId}`)
        chrome.action.setBadgeText({ tabId, text: '' })
    }
})