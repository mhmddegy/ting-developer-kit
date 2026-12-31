window.TingWidget.define({
  timer: null,
  init: function(ctx){
    this.el = document.getElementById('ting-widget-root');
    this.ctx = ctx;
    this.render();
    var self = this;
    this.timer = setInterval(function(){ self.render(); }, 1000);
  },
  update: function(ctx){ this.ctx = ctx; this.render(); },
  unmount: function(){ if (this.timer) { clearInterval(this.timer); this.timer = null; } this.el = null; },
  render: function(){
    if (!this.el || !this.ctx) return;
    var cfg = this.ctx.config || {};
    var target = Date.parse(cfg.targetIso || '2027-01-15T18:00:00Z');
    var diff = Number.isFinite(target) ? Math.max(0, Math.floor((target - Date.now()) / 1000)) : 0;
    var d = Math.floor(diff / 86400);
    var h = Math.floor((diff % 86400) / 3600);
    var m = Math.floor((diff % 3600) / 60);
    var s = diff % 60;
    var title = document.createElement('div'); title.className = 'sc-title'; title.textContent = cfg.title || 'Season Launch';
    var time = document.createElement('div'); time.className = 'sc-time';
    if (!Number.isFinite(target)) time.textContent = 'Set a valid event date';
    else if (diff === 0) time.textContent = 'Season live';
    else time.textContent = d + 'd ' + String(h).padStart(2,'0') + 'h ' + String(m).padStart(2,'0') + 'm ' + String(s).padStart(2,'0') + 's';
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'sc-link';
    btn.textContent = cfg.ctaLabel || 'View Details';
    var self = this;
    btn.addEventListener('click', function(){
      self.ctx.invoke('navigation.page', { pageId: cfg.targetPageId || 'patch-notes' }).catch(function(){});
    });
    this.el.replaceChildren(title, time, btn);
  }
});
