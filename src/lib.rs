use std::path;

use js_sys::Function;
use serde::Serialize;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::HtmlElement;
use web_sys::HtmlMediaElement;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaItem {
    url: String,
    kind: String,
    source: String,
    filename: String,
    downloadable: bool
}

const EXT_KINDS: &[(&str, &str)] = &[
    ("mp4" , "video"), ("webm", "video"), ("m4v", "video"), ("mov", "video"), ("mkv", "video"), 
    ("mp3", "audio"), ("m4a", "audio"), ("ogg", "audio"), ("acc", "audio"),
    ("flac", "audio"), ("wav", "audio"),
    ("m3u8", "hls"), ("mpd", "dash"),
];

const MIN_MEDIA_BYTES: f64 = 50_000.0;

fn path_ext(url: &str) -> Option<String> {
    let path = url.split(['?', '#']).next()?;
    let last = path.rsplit('/').next()?;
    let (_, ext) = last.rsplit_once('.')?;
    
    Some(ext.to_ascii_lowercase())
}

fn filename_for(url: &str, kind: &str) -> String {
    let path = url.split(['?', '#']).next().unwrap_or("");
    let last = path.rsplit('/').next().unwrap_or("");
    if last.contains('.') && !last.is_empty() && !url.starts_with("blob:"){
        return last.to_string();
    }
    match kind {
        "audio" => "audio.mp3".into(),
        "hls" => "playlist.m3u8".into(),
        "dash" => "manifest.mpd".into(),
        _ => "video.mp4".into(),
    }
}

fn to_js(item: & MediaItem) -> JsValue {
    serde_wasm_bindgen::to_value(item).unwrap_or(JsValue::NULL)
}

#[wasm_bindgen]
pub fn classify_response(url: &str, content_type: &str, content_length: Option<f64>) -> JsValue {
    let ct = content_type.split(';').next().unwrap_or("").trim().to_ascii_lowercase();

    if ct == "video/mp2t" || ct == "video/iso.segment" || url.contains(".m4s") {
        return JsValue::NULL;
    }
    
    let kind = match ct.as_str() {
        "application/vnd.apple,mpegurl" | "application/x-mpegurl" | "audio/mpegurl" => Some("hls"),
        "application/dash+xml" => Some("dash"),
        c if c.starts_with("video/") => Some("video"),
        c if c.starts_with("audio") => Some("audio"),
        _ => path_ext(url).and_then(|e| {
            EXT_KINDS.iter().find(|(x, _)| *x == e).map(|(_, k)| *k)
        }),

    };

    let Some(kind) = kind else { return JsValue::NULL };

    if matches!(kind, "video" | "audio") {
        if let Some(len) = content_length {
            if len < MIN_MEDIA_BYTES {return JsValue::NULL;}
        } 
    }

    to_js(&MediaItem { 
        url: url.to_string(), 
        kind: kind.to_string(),
        source: "network".into(), 
        filename: filename_for(url, kind), 
        downloadable: kind == "video" || kind == "audio", 
    })
}

fn report(el: &HtmlMediaElement, cb: &js_sys::Function) {
    let src = el.current_src();
    if src.is_empty() {return;}

    let is_blob = src.starts_with("blob:");
    let kind = if is_blob {
        "blob"
    } else if el.tag_name().eq_ignore_ascii_case("audio") {
        "audio"
    }else {
        "video"
    };

    let item = MediaItem{
        filename: filename_for(&src, kind),
        url: src,
        kind: kind.into(),
        source: "element".into(),
        downloadable: !is_blob,
    };
    let  _ = cb.call1(&JsValue::NULL, &to_js(&item));
}

#[wasm_bindgen]
pub fn start_watching(on_media: js_sys::Function) -> Result<(), JsValue> {
    let document = web_sys::window()
        .and_then(|w| w.document())
        .ok_or("no document")?;

    let existing = document.query_selector_all("video , audio")?;
    for i in 0..existing.length() {
        if let Some(el) = existing.item(i).and_then(|n| n.dyn_into::<HtmlMediaElement>().ok()) {
            report(&el, &on_media);
        }
    }

    let cb = on_media.clone();
    let handler = Closure::<dyn FnMut(web_sys::Event)>::new(move |e : web_sys::Event| {
        if let  Some(el) = e.target().and_then(|t| t.dyn_into::<HtmlMediaElement>().ok()) {
            report(&el, &cb);
        }
    });

    document.add_event_listener_with_callback_and_bool(
        "play", 
        handler.as_ref().unchecked_ref(),
        true,
    )?;
    handler.forget();
    Ok(())
}