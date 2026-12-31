window.TingWidget.define({
  init: function(ctx){ this.el = document.getElementById('ting-widget-root'); this.render(ctx); },
  update: function(ctx){ this.render(ctx); },
  unmount: function(){ if (this.el) this.el.textContent = ''; },
  render: function(ctx){
    if (!this.el) return;
    var online = !!(ctx.serverStatus && ctx.serverStatus.online);
    var players = (ctx.serverStatus && typeof ctx.serverStatus.players === 'number') ? ctx.serverStatus.players : 0;
    var row = document.createElement('div'); row.className = 'rqj-row';
    var dot = document.createElement('span'); dot.className = online ? 'rqj-dot' : 'rqj-dot off';
    var txt = document.createElement('span'); txt.textContent = online ? ('Online · ' + players + ' players') : (ctx.config.offlineLabel || 'Maintenance');
    row.appendChild(dot); row.appendChild(txt);
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'rqj-btn';
    btn.textContent = online ? (ctx.config.label || 'Quick Join') : (ctx.config.offlineLabel || 'Maintenance');
    btn.disabled = !online || !!(ctx.hostState && ctx.hostState.busy);
    btn.addEventListener('click', function(){
      ctx.invoke('launcher.play', { launchArgs: ctx.config.launchArgs || '' }).catch(function(){});
    });
    this.el.replaceChildren(row, btn);
  }
});
