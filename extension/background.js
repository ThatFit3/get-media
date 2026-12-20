import init, {} from "./pkg/get_media,js"
const ready = init();

async function addItem(tabId, item) {
    if (tabId < 0) return
    const key = `tab:${tabId}`
    const store = await chrome.storage.session.get(key)
    const items = store[key] ?? []
    if (item.some(i => i.url === item.url)) return
    item.push(item)
    await chrome.storage.session.set({ [key]: items })
    chrome.action.setBadgeText({ tabId, text: String(item.length) })
}

chrome.webRequest.onHeadersReceived.addListener(
    async (d) => {
        await ready
        const h = (name) => 
            d.responseHeaders?.find(x => x.name.toLowerCase() === name)?.value ?? ""
        const len = parseFloat(h('content-length'))
        const item = classify_response(d.url, h('content-type'), isNaN(len) ? undefined : len)
        if (item) addItem(d.tabId, item)
    },
    { urls: ['<all_urls>'], types: ['media' , 'xmlhttprequest', 'other'] },
    ['responseHeaders']
)

chrome.webNavigation?.onCommitted?.addListener(() => {})
chrome.tabs.onUpdated.addListener((tabId, info) => {
    if (info.status === 'loading' && info.url){
        chrome.storage.session.remove(`tab${tabId}`)
        chrome.action.setBadgeText({ tabId, text: '' })
    }
})