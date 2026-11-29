(function() {
  window.DD = window.DD || {};

  // ==========================================
  // 1. 用户系统
  // ==========================================
  DD.getCurrentUser = function() {
    try { return JSON.parse(localStorage.getItem("dadatata_current_user") || "null"); } 
    catch(e) { return null; }
  };

  DD.setCurrentUser = function(user) {
    localStorage.setItem("dadatata_current_user", JSON.stringify(user));
  };

  DD.logout = function() {
    localStorage.removeItem("dadatata_current_user");
    localStorage.removeItem("dadatata_active");
    window.location.href = "login.html";
  };

  // ==========================================
  // 2. 数据包云端同步 (Cloudflare KV)
  // ==========================================
  var syncTimer = null;
  
  DD.getPacks = function() { 
    var user = DD.getCurrentUser();
    var key = user ? "dadatata_packs_" + user.eyg : "dadatata_packs_guest";
    try { return JSON.parse(localStorage.getItem(key) || "[]"); } 
    catch(e) { return []; } 
  };
  
  DD.savePacks = function(packs) { 
    var user = DD.getCurrentUser();
    var key = user ? "dadatata_packs_" + user.eyg : "dadatata_packs_guest";
    localStorage.setItem(key, JSON.stringify(packs)); 
    
    if (user) {
      var statusEl = document.getElementById("sync-status");
      if (statusEl) statusEl.innerHTML = "☁️ 同步中...";

      clearTimeout(syncTimer);
      syncTimer = setTimeout(async function() {
        try {
          var res = await fetch('/api/save_packs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ eyg: user.eyg, packs: packs })
          });
          if (!res.ok) throw new Error("HTTP " + res.status);
          if (statusEl) statusEl.innerHTML = "✅ 已同步";
        } catch(e) {
          console.error("云端同步失败", e);
          if (statusEl) statusEl.innerHTML = "❌ 同步失败";
        }
      }, 500);
    }
  };

  DD.syncFromCloud = async function() {
    var user = DD.getCurrentUser();
    if (!user) return;
    var key = "dadatata_packs_" + user.eyg;
    var statusEl = document.getElementById("sync-status");
    if (statusEl) statusEl.innerHTML = "☁️ 获取云端...";

    try {
      var res = await fetch('/api/get_packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eyg: user.eyg })
      });
      
      if (!res.ok) throw new Error("HTTP " + res.status);
      var data = await res.json();
      
      var cloudPacks = data.packs || [];
      var localPacks = DD.getPacks();

      if (cloudPacks.length > 0) {
        localStorage.setItem(key, JSON.stringify(cloudPacks));
      } else if (localPacks.length > 0) {
        DD.savePacks(localPacks);
      }
      
      if (statusEl) statusEl.innerHTML = "✅ 已同步";
    } catch(e) {
      console.error("拉取云端失败", e);
      if (statusEl) statusEl.innerHTML = "❌ 网络错误";
    }
  };

  DD.getActiveId = function() { return localStorage.getItem("dadatata_active") || ""; };
  DD.setActiveId = function(id) { localStorage.setItem("dadatata_active", id); };
  
  DD.getActivePack = function() {
    var packs = DD.getPacks(); 
    var id = DD.getActiveId();
    for (var i = 0; i < packs.length; i++) {
      if (packs[i].id === id) return packs[i];
    }
    return null;
  };
  
  DD.getVersion = function(idx) {
    if (!window.DD_VERSIONS) return { label: "未知", singular: true, useId: true };
    return window.DD_VERSIONS[idx] || window.DD_VERSIONS[window.DD_DEFAULT_VERSION];
  };

  // ==========================================
  // 3. 通用工具
  // ==========================================
  DD.esc = function(s) { 
    return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); 
  };
  
  DD.highlight = function(obj) {
    var json = typeof obj === "string" ? obj : JSON.stringify(obj, null, 2);
    return json.replace(/("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*")(\s*:)?|(-?\d+\.?\d*)|(true|false|null)/g, function(m) {
      var cls = "p";
      if (/^"/.test(m)) cls = /:$/.test(m) ? "k" : "s";
      else if (/^-?\d/.test(m) || /^(true|false|null)$/.test(m)) cls = "n";
      return '<span style="color:' + (cls==='k'?'#0550ae':cls==='s'?'#0a7a39':cls==='n'?'#d97706':'#71717a') + '">' + DD.esc(m) + '</span>';
    });
  };

  // ==========================================
  // 4. 工作区 UI 初始化
  // ==========================================
  DD.initWorkspace = function(currentTab) {
    var pack = DD.getActivePack();
    if (!pack) { 
      alert("未找到活动数据包，请回主页重新创建。"); 
      window.location.href = "../index.html"; 
      return false; 
    }

    var bc = document.getElementById("app-breadcrumb");
    if (bc) {
      bc.innerHTML = '<a href="../index.html">主页</a> <span>/</span> <span class="cur">' + DD.esc(pack.name) + '</span> <span>/</span> <span class="cur">' + currentTab + '</span>';
    }

    var nav = document.getElementById("app-sidebar");
    if (nav) {
      var tabs = [
        { id: "recipe", name: "配方", url: "recipe.html", icon: "⚒" },
        { id: "loot", name: "战利品", url: "loot.html", icon: "🎲" },
        { id: "item", name: "物品", url: "item.html", icon: "◆" },
        { id: "advancement", name: "进度", url: "advancement.html", icon: "🏆" },
        { id: "function", name: "函数", url: "function.html", icon: "⚡" } 
      ];
      var navHtml = "";
      for (var i=0; i<tabs.length; i++) {
        var t = tabs[i];
        navHtml += '<a href="' + t.url + '" class="side-tile ' + (t.id === currentTab ? 'active' : '') + '"><span class="tile-icon">' + t.icon + '</span><span>' + t.name + '</span></a>';
      }
      nav.innerHTML = navHtml;
    }

    var headerInfo = document.getElementById("header-pack-info");
    if (headerInfo) {
      var iconSrc = pack.icon || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" fill="%23f4f4f5"><rect width="32" height="32" rx="0"/></svg>';
      headerInfo.innerHTML = '<img class="pack-icon-small" src="' + iconSrc + '"><div class="pack-meta"><h4>' + DD.esc(pack.name) + '</h4><p>' + DD.esc(pack.description || '暂无简介') + '</p></div>';
      headerInfo.onclick = function() { openPackModal(pack); };
    }
    return true;
  };

  // ==========================================
  // 5. 保存文件 (支持 mcfunction 及自动生成 Tag)
  // ==========================================
  DD.saveFile = function(kind, fileName, dataObj, isRawText) {
    var packs = DD.getPacks(); 
    var id = DD.getActiveId(); 
    var pack = null;
    for (var i=0; i<packs.length; i++) {
      if (packs[i].id === id) { pack = packs[i]; break; }
    }
    if (!pack) return { ok: false, msg: "找不到数据包" };

    var v = DD.getVersion(pack.versionIndex);
    var path = "", content = "";

    if (kind === "function") {
      // 去除多余的 .mcfunction 后缀
      var cleanName = fileName.replace(/\.mcfunction$/i, '');
      path = "data/" + pack.namespace + "/function/" + cleanName + ".mcfunction";
      content = dataObj;
    } else {
      var dir = "";
      if (kind === "recipe") dir = v.singular ? "recipe" : "recipes";
      else if (kind === "loot") dir = v.singular ? "loot_table" : "loot_tables";
      else if (kind === "advancement") dir = v.singular ? "advancement" : "advancements";
      else if (kind === "item") dir = "item";
      path = "data/" + pack.namespace + "/" + dir + "/" + fileName + ".json";
      content = JSON.stringify(dataObj, null, 2);
    }

    // 查重并覆盖
    var existingIdx = -1;
    for (var j=0; j<pack.files.length; j++) {
      if (pack.files[j].path === path) { existingIdx = j; break; }
    }
    
    if (existingIdx >= 0) {
      pack.files[existingIdx].content = content;
    } else {
      pack.files.push({ path: path, kind: kind, content: content });
    }

    // 自动生成 load / tick 标签
    if (kind === "function" && (fileName === "load" || fileName === "tick")) {
      var tagPath = "data/minecraft/tags/function/" + fileName + ".json";
      var tagContent = JSON.stringify({ values: [pack.namespace + ":" + fileName] }, null, 2);
      var tagExists = false;
      for (var k=0; k<pack.files.length; k++) {
        if (pack.files[k].path === tagPath) {
          tagExists = true;
          var existingVals = JSON.parse(pack.files[k].content).values || [];
          if (existingVals.indexOf(pack.namespace + ":" + fileName) === -1) {
            existingVals.push(pack.namespace + ":" + fileName);
            pack.files[k].content = JSON.stringify({ values: existingVals }, null, 2);
          }
          break;
        }
      }
      if (!tagExists) {
        pack.files.push({ path: tagPath, kind: "tag", content: tagContent });
      }
    }

    DD.savePacks(packs);
    return { ok: true, path: path };
  };

  // ==========================================
  // 6. 物品下拉框
  // ==========================================
  DD.initItemInput = function(input, drop, onSelect) {
    if (!input || !drop) return;
    input.onfocus = input.oninput = function() {
      if (!window.DD_ITEMS) return;
      var v = input.value.toLowerCase();
      var filtered = window.DD_ITEMS.filter(function(x) { return x[0].indexOf(v) > -1 || x[1].indexOf(v) > -1; }).slice(0, 30);
      drop.innerHTML = filtered.map(function(x) { 
        return '<div class="opt" data-id="minecraft:' + x[0] + '"><span>' + x[1] + '</span><span class="en">minecraft:' + x[0] + '</span></div>'; 
      }).join("") || '<div class="opt">无匹配</div>';
      drop.classList.add("open");
      drop.querySelectorAll(".opt[data-id]").forEach(function(el) {
        el.onmousedown = function(e) { 
          e.preventDefault(); input.value = this.getAttribute("data-id"); 
          onSelect(this.getAttribute("data-id")); drop.classList.remove("open"); 
        };
      });
    };
    input.oninput = function() { onSelect(input.value); input.onfocus(); };
    input.onblur = function() { setTimeout(function(){ drop.classList.remove("open"); }, 150); };
  };

  // ==========================================
  // 7. 树状目录渲染
  // ==========================================
  DD.renderTree = function() {
    var pack = DD.getActivePack(); var el = document.getElementById("tree-preview");
    if (!el || !pack) return;
    var v = DD.getVersion(pack.versionIndex);
    var dirs = { recipe: [], advancement: [], item: [], loot: [], function: [], tag: [] };
    pack.files.forEach(function(f) { var name = f.path.split("/").pop(); if (dirs[f.kind]) dirs[f.kind].push(name); });

    var html = '<ul class="tree-root"><li class="tree-node"><span class="tree-item"><span class="tree-icon">📦</span><span class="tree-folder">' + pack.namespace + '.zip</span></span><ul>';
    html += '<li class="tree-node"><span class="tree-item"><span class="tree-icon">📄</span><span class="tree-file">pack.mcmeta</span></span></li>';
    if (pack.icon) html += '<li class="tree-node"><span class="tree-item"><span class="tree-icon">🖼️</span><span class="tree-file">pack.png</span></span></li>';
    
    if (pack.files.length > 0) {
      html += '<li class="tree-node"><span class="tree-item"><span class="tree-icon">📁</span><span class="tree-folder">data</span></span><ul>';
      html += '<li class="tree-node"><span class="tree-item"><span class="tree-icon">📁</span><span class="tree-folder">' + pack.namespace + '</span></span><ul>';
      var kinds = [
        { key: "advancement", dir: v.singular ? "advancement" : "advancements" },
        { key: "function", dir: "function" },
        { key: "item", dir: "item" },
        { key: "loot", dir: v.singular ? "loot_table" : "loot_tables" },
        { key: "recipe", dir: v.singular ? "recipe" : "recipes" }
      ];
      kinds.forEach(function(k) {
        if (dirs[k.key].length > 0) {
          html += '<li class="tree-node"><span class="tree-item"><span class="tree-icon">📁</span><span class="tree-folder">' + k.dir + '</span></span><ul>';
          dirs[k.key].forEach(function(file) { html += '<li class="tree-node"><span class="tree-item"><span class="tree-icon">📄</span><span class="tree-file">' + file + '</span></span></li>'; });
          html += '</ul></li>';
        }
      });
      html += '</ul></li></ul></li>';
    }
    el.innerHTML = html + '</ul></li></ul>';
  };

  // ==========================================
  // 8. 数据包信息弹窗
  // ==========================================
  function openPackModal(pack) {
    var modal = document.getElementById("pack-modal");
    if (!modal) return;
    document.getElementById("modal-name").value = pack.name;
    document.getElementById("modal-desc").value = pack.description || "";
    var previewImg = document.getElementById("modal-icon-preview");
    previewImg.src = pack.icon || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" fill="%23eee"><rect width="64" height="64" rx="0"/><text x="32" y="36" font-size="24" text-anchor="middle" fill="%23999">?</text></svg>';
    var currentIcon = pack.icon;
    
    document.getElementById("modal-icon-input").onchange = function(e) {
      var file = e.target.files[0]; if (!file) return;
      var reader = new FileReader();
      reader.onload = function(evt) {
        var img = new Image();
        img.onload = function() {
          var canvas = document.createElement("canvas"); var ctx = canvas.getContext("2d");
          var size = Math.min(img.width, img.height); var sx = (img.width - size) / 2, sy = (img.height - size) / 2;
          canvas.width = 128; canvas.height = 128; ctx.drawImage(img, sx, sy, size, size, 0, 0, 128, 128);
          currentIcon = canvas.toDataURL("image/png"); previewImg.src = currentIcon;
        };
        img.src = evt.target.result;
      };
      reader.readAsDataURL(file);
    };
    
    document.getElementById("modal-save").onclick = function() {
      var packs = DD.getPacks();
      for (var i=0; i<packs.length; i++) {
        if (packs[i].id === pack.id) {
          packs[i].name = document.getElementById("modal-name").value;
          packs[i].description = document.getElementById("modal-desc").value;
          if (currentIcon) packs[i].icon = currentIcon;
          break;
        }
      }
      DD.savePacks(packs);
      modal.classList.remove("open");
      location.reload(); 
    };
    modal.classList.add("open");
  }

  document.addEventListener("click", function(e) {
    if (e.target.classList.contains("modal-overlay")) e.target.classList.remove("open");
    if (!e.target.closest(".item-wrap")) document.querySelectorAll(".dropdown").forEach(function(d) { d.classList.remove("open"); });
  });

  // ==========================================
  // 9. 打包 ZIP 下载 (含二进制图片处理)
  // ==========================================
  DD.downloadZip = function() {
    var pack = DD.getActivePack(); if (!pack) return;
    var v = DD.getVersion(pack.versionIndex);
    var meta = { pack: { description: pack.description || "Dadatata 生成" } };
    if (v.mode === "legacy") meta.pack.pack_format = v.format;
    else { meta.pack.min_format = v.min; meta.pack.max_format = v.max; }

    var entries = [{ name: "pack.mcmeta", data: new TextEncoder().encode(JSON.stringify(meta, null, 2)) }];
    if (pack.icon) {
      var base64 = pack.icon.split(',')[1]; var binary_string = window.atob(base64); var len = binary_string.length; var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) bytes[i] = binary_string.charCodeAt(i);
      entries.push({ name: "pack.png", data: bytes });
    }
    
    for (var i = 0; i < pack.files.length; i++) {
      var f = pack.files[i];
      if (f.kind === "texture") {
        var b64 = f.content.split(',')[1]; var bs = window.atob(b64); var l = bs.length; var u8 = new Uint8Array(l);
        for (var j = 0; j < l; j++) u8[j] = bs.charCodeAt(j);
        entries.push({ name: f.path, data: u8 });
      } else {
        entries.push({ name: f.path, data: new TextEncoder().encode(f.content) });
      }
    }

    var chunks = [], central = [], offset = 0;
    function crc32(bytes) { var crc = 0xFFFFFFFF; for (var i = 0; i < bytes.length; i++) { crc ^= bytes[i]; for (var j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0); } return (crc ^ 0xFFFFFFFF) >>> 0; }
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i], nameB = new TextEncoder().encode(e.name), dataB = e.data;
      var crc = crc32(dataB);
      var lh = new Uint8Array(30 + nameB.length), dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint32(14, crc, true); dv.setUint32(18, dataB.length, true); dv.setUint32(22, dataB.length, true);
      dv.setUint16(26, nameB.length, true); lh.set(nameB, 30); chunks.push(lh); if (dataB.length) chunks.push(dataB);
      var cd = new Uint8Array(46 + nameB.length), dv2 = new DataView(cd.buffer);
      dv2.setUint32(0, 0x02014b50, true); dv2.setUint32(16, crc, true); dv2.setUint32(20, dataB.length, true); dv2.setUint32(24, dataB.length, true);
      dv2.setUint16(28, nameB.length, true); dv2.setUint32(42, offset, true); cd.set(nameB, 46); central.push(cd); offset += lh.length + dataB.length;
    }
    var cdSize = 0; central.forEach(function(c){ cdSize += c.length; });
    var eocd = new Uint8Array(22), dv3 = new DataView(eocd.buffer);
    dv3.setUint32(0, 0x06054b50, true); dv3.setUint16(8, entries.length, true); dv3.setUint16(10, entries.length, true);
    dv3.setUint32(12, cdSize, true); dv3.setUint32(16, offset, true);
    
    var blob = new Blob(chunks.concat(central).concat([eocd]), { type: "application/zip" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = pack.namespace + ".zip";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };
})();