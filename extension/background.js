import init, {classify_response} from "./pkg/get_media.js"
const ready = init();

let queue = Promise.resolve()

function enqueue(task) {
    queue = queue.then(task).catch(console.error)
    return queue
}

function setBadge (tabId, count) {
    chrome.action.setBadgeText({ tabId, text: count? String(count) : "" })
}

function addItem(tabId, item) {
    if (tabId < 0) return

    return enqueue(async () => {
        const key = `tab${tabId}`
        const items = (await chrome.storage.session.get(key))[key] ?? []
        if (items.some(i => i.url === item.url)) return
        items.push(item)
        console.log("SAVED", item.filemname, "total", items.length)
        await chrome.storage.session.set({[key]: items})
        setBadge(tabId, items.length)
    })
}

function clearTab(tabId) {
    return enqueue(async () => {
        await chrome.storage.session.remove(`tab:${tabId}`)
        setBadge(tabId, 0)
    })
}

function youtubeUrl (raw) {
    try {
        const u = new URL(raw)
        let id = null
        if (u.hostname === "youtu.be"){
            id = u.pathname.slice(1)
        }else if (["www.youtube.com", "youtube.com", "m.youtube.com", "music.youtube.com"].includes(u.hostname)){
            if (u.pathname === "/watch") id = u.searchParams.get("v")
            else if(u.pathname.startsWith("/shorts/")) id = u.pathname.split("/")[2]
        }

        return id ? `https://www.youtube.com/watch?v=${id}` : null
    } catch (error) {
        return null
    }
}

function syncYoutube(tabId, tab) {
    return enqueue(async () => {
        const key = `tab:${tabId}`
        const store = await chrome.storage.session.get(key)
        const old = store[key] ?? []
        const url = youtubeUrl(tab.url)

        const items = old.filter(i => i.kind !== "youtube")

        if (url) {
            const title = (tab.title ?? "Video").replace(/ - Youtube$/, "")
            items.push({ kind: "youtube", url, filename: title, downloadable: true })
        }
        if (!url && items.length == old.length) return

        await chrome.storage.session.set({ [key]: items })
        setBadge(tabId, items.length)
    })
}

const activeDownloads = new Set()

function ytdl(type, url, tabId){
    if (activeDownloads.has(url)) return
    activeDownloads.add(url)

    const format = type === "download-mp4" ? "mp4" : "mp3"
    const key = `dl:${url}`
    const save = (state) => {
        enqueue(() => chrome.storage.session.set({ [key]: {format, ...state} }))
    }
    const badge = (text) => {
        chrome.action.setBadgeText({ tabId, text }).catch(() => {})
    }

    let finished = false
    const finish = (ok, error) => {
        if(finished) return
        finished = true
        activeDownloads.delete(url)
        save({ status: ok ? "ok" : "error", error })
        badge(ok? "ok" : "nay")
    }

    save({status: "downloading"})
    badge("...")

    try {
        const port = chrome.runtime.connectNative("get_media_host")
        port.onMessage.addListener((res) => {
            if (typeof res.progress === "number"){
                save({status: "downloading", progress: res.progress})
                return
            }
            console.log("ytdl res:", res)
            if(typeof res.ok !== "boolean") return
            finish(res.ok, res.error)
            port.disconnect()
        })
        port.onDisconnect.addListener(() => {
            const error = port.error?.message ?? chrome.runtime.lastError?.message
            finish( false, error ?? "Native host closes early" )
        })
        port.postMessage({ type, url })
    } catch (e) {
        console.error("native host error")
        finish(false, e.message)
    }
}

async function listItems(tabId) {
    const all = await chrome.storage.session.get(null)
    const items = [...(all[`tab:${tabId}`] ?? [])]
    for (const [key, list] of Object.entries(all)) {
        if (!key.startsWith("tab:")) continue
        for (const item of list){
            if (item.kind === "youtube" && !items.some(i => i.url === item.url)) items.push(item)
        }
    }
    return items
}

chrome.tabs.onRemoved.addListener((tabId) => {
    enqueue(() => chrome.storage.session.remove(`tab:${tabId}`))
})

chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (change.status === "loading" && change.url) clearTab(tabId)
    if (change.url || change.title || change.status === "complete") {
        syncYoutube(tabId , tab)
    }
})

chrome.webRequest.onHeadersReceived.addListener(
    async (d) => {
        await ready
        if (new URL(d.url).hostname.endsWith(".googlevideo.com")) return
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
        listItems(msg.tabId).then(reply)
        return true
    }else if (msg.type === "download"){
        chrome.downloads.download({ url: msg.item.url, filename: msg.item.filename })
    }else if (msg.type === "ytdl-video") {  // yt video download (mp4)
        ytdl("download-mp4", msg.url, msg.tabId)
    }else if (msg.type === "ytdl-audio") { // yt audio download (mp3)
        ytdl("download-mp3", msg.url, msg.tabId)
    }
})
