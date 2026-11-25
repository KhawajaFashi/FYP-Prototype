// Present existing operations in separate panels; lifecycle logic stays in app.js.
export function organizeSandboxWorkspace(dialog, focusedTab=null,onSelect=()=>{}) {
  const previous=dialog.dataset.workspaceTab;
  const selected=['discovery','knowledge'].includes(previous)?'analysis':previous||'overview';
  const focused=focusedTab||document.activeElement?.dataset?.workspaceTab;
  dialog.classList.add('sandbox-workspace');
  const heading=dialog.querySelector('.modal-heading');
  const title=heading.querySelector('h2');title.id='sandbox-workspace-title';dialog.setAttribute('aria-labelledby',title.id);
  const tabs=[['overview','Overview'],['services','Services'],['analysis','Analysis'],['planning','AI planning'],['maintenance','Maintenance']];
  const layout=document.createElement('div');layout.className='workspace-layout';
  const nav=document.createElement('nav');nav.className='workspace-nav';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Application workspace');nav.setAttribute('aria-orientation','vertical');
  const main=document.createElement('div');main.className='workspace-content';
  const panels=new Map();
  for(const [id,label] of tabs){
    const button=document.createElement('button');button.type='button';button.id='workspace-tab-'+id;button.dataset.workspaceTab=id;button.textContent=label;button.setAttribute('role','tab');button.setAttribute('aria-controls','workspace-panel-'+id);nav.append(button);
    const panel=document.createElement('section');panel.id='workspace-panel-'+id;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',button.id);panels.set(id,panel);main.append(panel);
  }
  const move=(selector,id)=>{const node=dialog.querySelector(selector);if(node)panels.get(id).append(node);};
  move('.detail-meta','overview');
  const description=[...dialog.children].find(n=>n.tagName==='P');if(description)panels.get('overview').append(description);
  move('.error-message','overview');
  for(const controls of [...dialog.children].filter(n=>n.classList.contains('runtime-controls')))panels.get('overview').append(controls);
  move('[aria-label="Infrastructure connection"]','overview');
  move('.container-list','services');
  for(const [selector,id] of [['#view-planning','planning']]){
    const section=dialog.querySelector(selector)?.closest('section');if(section)panels.get(id).append(section);
  }
  move('#analysis-workspace','analysis');
  for(const details of [...dialog.children].filter(n=>n.tagName==='DETAILS'))panels.get('maintenance').append(details);
  move('#remove-sandbox','maintenance');move('#delete-confirmation','maintenance');
  const foot=dialog.querySelector('.modal-actions');if(foot)foot.classList.add('workspace-footer');
  layout.append(nav,main);heading.after(layout);
  function select(id,focus=false){
    dialog.dataset.workspaceTab=panels.has(id)?id:'overview';
    for(const button of nav.children){const active=button.dataset.workspaceTab===dialog.dataset.workspaceTab;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;if(active&&focus)button.focus();}
    for(const [key,panel] of panels)panel.hidden=key!==dialog.dataset.workspaceTab;
    onSelect(dialog.dataset.workspaceTab);
  }
  nav.addEventListener('click',event=>{const button=event.target.closest('[data-workspace-tab]');if(button)select(button.dataset.workspaceTab);});
  nav.addEventListener('keydown',event=>{
    const keys=['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'];if(!keys.includes(event.key))return;
    event.preventDefault();const buttons=[...nav.children],index=buttons.indexOf(document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(['ArrowUp','ArrowLeft'].includes(event.key)?-1:1)+buttons.length)%buttons.length;
    select(buttons[next].dataset.workspaceTab,true);
  });
  select(selected,Boolean(focused));
}
