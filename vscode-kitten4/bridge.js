(function () {
  'use strict';
  var config = window.__kitten4BridgeConfig || {};
  var key = config.key;
  var preview = config.preview;
  var api, ready = false, timer, lastSnapshot, moduleLoader;
  function status(text) { var e=document.getElementById('kitten4-status'); if(e) e.textContent=text; }
  function send(type, data) { if (!preview) fetch('/__kitten4_bridge/' + key, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({type:type,data:data})}).catch(function(e){console.error('Kitten4 bridge:',e)}); }
  function loader() {
    if (moduleLoader) return moduleLoader;
    var result;
    window.webpackJsonp.push([['kitten4-vscode-bridge'], { 'kitten4-vscode-bridge': function (m, e, r) { result = r; } }, [['kitten4-vscode-bridge']]]);
    if (!result) throw new Error('Kitten4 模块加载器不可用');
    moduleLoader = result;
    return result;
  }
  function schedule() {
    if (!ready || preview) return;
    clearTimeout(timer);
    timer = setTimeout(function () {
      try { var data = JSON.stringify(api.snapshot()); if (data !== lastSnapshot) { lastSnapshot = data; send('change', data); } }
      catch (e) { send('error', e.message); }
    }, 800);
  }
  function load(text, start) {
    ready = false; document.body.classList.remove('kitten4-loaded'); status('正在加载作品…');
    var parsed = JSON.parse(text);
    if (!parsed.theatre || !parsed.theatre.scenes || !parsed.theatre.actors) throw new Error('不是完整的 Kitten4 作品');
    api.load(text).then(function () {
      lastSnapshot = JSON.stringify(api.snapshot()); ready = true; document.body.classList.add('kitten4-loaded');
      if (preview) {
        // The editor can recreate the start button after the bcm4 load event.
        // Retry briefly so preview mode actually enters the runtime instead of
        // leaving the stage in edit mode with the control hidden by preview CSS.
        var tries = 0;
        var startPreview = function () {
          var begin = document.getElementById('btn_trigger');
          if (begin) { begin.click(); return; }
          if (++tries < 20) setTimeout(startPreview, 250);
          else console.warn('Kitten4 preview start button not found');
        };
        setTimeout(startPreview, 250);
      } else send('loaded', lastSnapshot);
      if (start) start();
    }).catch(function (e) { status('作品加载失败：' + e.message); send('error', e.message); });
  }
  function receive(message) {
    try {
      if (message.type === 'load') load(message.data);
      if (message.type === 'snapshot') {
        if (!ready) throw new Error('作品还没有加载完成');
        var data = JSON.stringify(api.snapshot());
        send('snapshot', { id: message.id, data: data });
      }
    } catch (e) { send('error', e.message); }
  }
  function poll() {
    fetch('/__kitten4_bridge/' + key, {cache:'no-store'}).then(function(r) {
      if (!r.ok) throw new Error('桥接已断开'); return r.json();
    }).then(function(messages) { messages.forEach(receive); }).catch(function(e) { console.error('Kitten4 bridge:',e); }).finally(function() { setTimeout(poll, 200); });
  }
  function init() {
    try {
      var r = loader(), store = r('ALsR').a, events = r('iTM4').a, serializer = r('3PHN'), actions = r('7zTG');
      if (!store || !events || !serializer || !actions || !window.Blockly || !Blockly.mainWorkspace) throw new Error('编辑器尚未准备好');
      api = {
        snapshot: function () { return serializer.d(); },
        load: function (text) { return new Promise(function (resolve, reject) {
          var timeout = setTimeout(function () { events.removeListener('load_bcm_success', done); reject(new Error('作品加载超时或失败，无法保存')); }, 30000);
          var wanted = JSON.parse(text);
          function done() {
            try { var current = serializer.d(); var same = ['scenes','actors'].every(function(kind) { return JSON.stringify(Object.keys(current.theatre[kind] || {}).sort()) === JSON.stringify(Object.keys(wanted.theatre[kind] || {}).sort()); });
              if (!same) return; clearTimeout(timeout); events.removeListener('load_bcm_success', done); resolve();
            } catch (e) { console.warn('Kitten4 load verification:', e); }
          }
          events.on('load_bcm_success', done);
          try { store.dispatch(actions.b({ file: new File([text], 'project.bcm4', { type: 'application/json' }) })); }
          catch (e) { clearTimeout(timeout); events.removeListener('load_bcm_success', done); reject(e); }
        }); }
      };
      store.get_store().subscribe(schedule);
      Blockly.mainWorkspace.add_change_listener(function (e) { if (!e.isUiEvent && e.type !== 'ui') schedule(); });
      if (preview) setTimeout(function () { fetch('/__kitten4_preview/' + encodeURIComponent(preview)).then(function (r) { if (!r.ok) throw new Error('预览快照已失效'); return r.text(); }).then(function (text) { load(text); }).catch(function (e) { status('预览加载失败：' + e.message); }); }, 2000);
      else { poll(); setTimeout(function(){send('ready');}, 2000); }
    } catch (e) { console.warn('Kitten4 bridge initialization:', e.message); setTimeout(init, 2000); }
  }
  setTimeout(init, 500);
})();
