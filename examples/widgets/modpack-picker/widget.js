window.TingWidget.define({
  selected: 'standard',
  init: function(ctx){
    this.el = document.getElementById('ting-widget-root');
    this.ctx = ctx;
    this.changed = false;
    var self = this;
    ctx.invoke('storage.widgetState', { key: 'profile' }, 'get')
      .then(function(val){
        if (self.changed || !self.el) return;
        if (val === 'lite' || val === 'standard' || val === 'ultra') self.selected = val;
        self.render();
      })
      .catch(function(){ self.render(); });
    this.render();
  },
  update: function(ctx){ this.ctx = ctx; this.render(); },
  unmount: function(){ if (this.el) this.el.textContent = ''; this.el = null; },
  render: function(){
    if (!this.el || !this.ctx) return;
    var self = this;
    var head = document.createElement('div'); head.className = 'mp-head'; head.textContent = this.ctx.config.heading || 'Modpack Profile';
    var row = document.createElement('div'); row.className = 'mp-row';
    ['lite','standard','ultra'].forEach(function(p){
      var b = document.createElement('button'); b.type = 'button';
      b.className = self.selected === p ? 'mp-opt active' : 'mp-opt';
      b.setAttribute('aria-pressed', String(self.selected === p));
      b.textContent = p.toUpperCase();
      b.addEventListener('click', function(){
        self.changed = true;
        self.selected = p;
        self.ctx.invoke('storage.widgetState', { key: 'profile', value: p }, 'set').catch(function(){});
        self.render();
        self.el.querySelector('.mp-opt.active').focus();
      });
      row.appendChild(b);
    });
    var play = document.createElement('button'); play.type = 'button'; play.className = 'mp-play';
    play.disabled = !!(this.ctx.hostState && this.ctx.hostState.busy);
    play.textContent = this.ctx.config.playLabel || 'Launch Profile';
    play.addEventListener('click', function(){
      self.ctx.invoke('launcher.play', { launchArgs: '--profile=' + self.selected }).catch(function(){});
    });
    this.el.replaceChildren(head, row, play);
  }
});
