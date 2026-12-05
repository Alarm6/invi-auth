function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const tabs = document.querySelector('#tabs');
const panel = document.querySelector('#direction-panel');

function activateTab(tabList, tabPanel, index) {
  Array.from(tabList.children).forEach((tab, position) => {
    tab.setAttribute('aria-selected', String(position === index));
    tab.tabIndex = position === index ? 0 : -1;
  });
  tabPanel.setAttribute('aria-labelledby', tabList.children[index].id);
}

function bindTab(tabList, tabPanel, id, label, index, select) {
  const tab = element('button', label);
  tab.type = 'button';
  tab.id = id;
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', tabPanel.id);
  tab.addEventListener('click', () => select(index));
  tab.addEventListener('keydown', event => {
    const last = tabList.children.length - 1;
    const destinations = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const next = destinations[event.key];
    select(next);
    tabList.children[next].focus();
  });
  tabList.append(tab);
  return tab;
}

function showDirection(index) {
  const direction = directions[index];
  activateTab(tabs, panel, index);

  const copy = element('div');
  copy.append(element('h3', direction.title), element('p', direction.description));
  if (direction.projects?.length) {
    const link = element('a', 'Смотреть объекты направления', 'text-link');
    link.href = '#projects';
    copy.append(link);
  }

  const details = element('div');
  if (direction.services?.length) {
    const list = element('ul', '', 'services');
    direction.services.forEach(service => list.append(element('li', service)));
    details.append(element('h4', 'Что проектируем и исследуем'), list);
  }
  const introduction = element('div', '', 'direction-introduction');
  const outline = directionIconPaths[direction.id];
  if (outline) {
    const namespace = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(namespace, 'svg');
    const path = document.createElementNS(namespace, 'path');
    icon.setAttribute('class', 'direction-icon');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', outline);
    icon.append(path);
    introduction.append(icon);
  }
  introduction.append(copy);
  panel.replaceChildren(introduction, details);

  if (direction.people?.length) {
    const team = element('div', '', 'team');
    team.append(element('h4', 'Технические руководители направления'));
    const people = element('div', '', 'people');
    direction.people.forEach(person => {
      const card = element('article', '', 'person');
      const photo = element('img');
      photo.src = person.image;
      photo.alt = person.name;
      photo.loading = 'lazy';
      const caption = element('div');
      caption.append(element('h5', person.name), element('p', person.role));
      card.append(photo, caption);
      people.append(card);
    });
    team.append(people);
    panel.append(team);
  }
}

const directionIconPaths = {
  science: 'M9 3h6m-5 0v7l-6 9a1.2 1.2 0 0 0 1 2h14a1.2 1.2 0 0 0 1-2l-6-9V3M7 15h10m-7 3h.01',
  metallurgy: 'M4 8h14l-2 10H6L4 8Zm3 0 4-5 4 5m3 2 3 2m-1 4c0 1-1 2-1 3a1 1 0 0 0 2 0c0-1-1-2-1-3Z',
  chemistry: 'M8 20V6a3 3 0 0 1 3-3h2a3 3 0 0 1 3 3v14M6 21h12M8 8h8m-8 5h8m-8 5h8M8 10H4m12 6h4',
  ore: 'M4 3h16l-3 5H7L4 3Zm3 5v8l3 5h4l3-5V8M8 10l5 8m3-8-3 8',
  heat: 'M3 7h14a2 2 0 0 1 0 4H7a2 2 0 0 0 0 4h10a2 2 0 0 1 0 4H3m0-14v4m0 8v4m19-15v12',
  adaptation: 'M5 3h9l4 4v4m-4-8v4h4M5 3v18h7M8 8h3m-3 4h4m-4 4h2m4 0h7m-2-2 2 2-2 2m2 3h-7m2-2-2 2 2 2',
};

directions.forEach((direction, index) => {
  bindTab(tabs, panel, 'tab-' + direction.id, direction.short, index, showDirection);
});

showDirection(0);

const grid = document.querySelector('#project-grid');
projects.forEach(project => {
  const card = element('article', '', 'project');
  card.id = 'project-' + project.id;
  const image = element('img');
  image.src = project.image;
  image.alt = 'Промышленная площадка — ' + project.name;
  image.loading = 'lazy';
  const info = element('div', '', 'project-info');
  info.append(element('p', project.place, 'location'), element('h3', project.name), element('p', project.description));
  card.append(image, info);
  grid.append(card);
});

const storyTabs = document.querySelector('#story-tabs');
const storyPanel = document.querySelector('#story-panel');
const story = document.querySelector('#institute-story');
const storyStage = story.querySelector('.story-stage');
const flightHost = story.querySelector('.story-flight');
const scrollStory = window.matchMedia('(min-height: 480px) and (prefers-reduced-motion: no-preference)');
const storyChapters = instituteStory.slice(0, 3);
let storyIndex = 0;
let storyFrame = 0;
let renderer;
let loadingFlight;
let flightUnavailable = false;
let destinationAfterFlight = location.hash;
const page = document.documentElement;

function finishFlightLoading() {
  if (!page.classList.contains('flight-loading')) return;
  page.classList.remove('flight-loading');
  if (!destinationAfterFlight || destinationAfterFlight === '#home') {
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }
  if (location.hash !== destinationAfterFlight) history.pushState(null, '', destinationAfterFlight);
  document.getElementById(destinationAfterFlight.slice(1))?.scrollIntoView({ behavior: 'instant' });
}

document.addEventListener('click', event => {
  if (!page.classList.contains('flight-loading') || event.defaultPrevented ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href^="#"]');
  if (!link || link.getAttribute('href') === '#') return;
  event.preventDefault();
  destinationAfterFlight = link.getAttribute('href');
});

function showStory(index) {
  storyIndex = index;
  const chapter = storyChapters[index];
  activateTab(storyTabs, storyPanel, index);

  const figure = element('figure');
  const caption = element('figcaption', chapter.caption);
  if (chapter.source) {
    const source = element('a', chapter.sourceLabel || 'Фото объекта');
    source.href = chapter.source;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    caption.append(source);
  }
  if (!scrollStory.matches || flightUnavailable) {
    const photo = element('img');
    photo.src = chapter.image;
    photo.alt = chapter.caption;
    figure.append(photo, caption);
  }

  const copy = element('div', '', 'story-copy');
  const link = element('a', chapter.linkLabel, 'text-link');
  link.href = chapter.link || '#directions';
  if (chapter.direction) {
    link.addEventListener('click', () => {
      const directionIndex = directions.findIndex(direction => direction.id === chapter.direction);
      if (directionIndex !== -1) showDirection(directionIndex);
    });
  }
  copy.append(element('h3', chapter.title), element('p', chapter.description, 'story-description'),
    element('p', chapter.summary, 'story-summary'), link);
  storyPanel.replaceChildren(figure, copy);
}

function goToStory(index) {
  showStory(index);
  if (!renderer || !scrollStory.matches) return;
  const distance = story.offsetHeight - storyStage.offsetHeight;
  window.scrollTo({
    top: window.scrollY + story.getBoundingClientRect().top + distance * renderer.chapters[index],
    behavior: 'instant'
  });
  requestStoryFrame();
}

function updateStoryFromScroll() {
  storyFrame = 0;
  if (!renderer || !scrollStory.matches) return;
  const bounds = story.getBoundingClientRect();
  const distance = story.offsetHeight - storyStage.offsetHeight;
  if (distance <= 0 || bounds.bottom < 0 || bounds.top > window.innerHeight) return;
  const progress = Math.max(0, Math.min(1, -bounds.top / distance));
  story.classList.toggle('story-arrival', progress < .40);
  const chapter = progress < .64 ? 0 : progress < .83 ? 1 : 2;
  if (chapter !== storyIndex) showStory(chapter);
  renderer.render(progress);
}

function requestStoryFrame() {
  if (!storyFrame) storyFrame = window.requestAnimationFrame(updateStoryFromScroll);
}

function configureStory() {
  story.classList.toggle('story-scroll', Boolean(renderer && scrollStory.matches));
  story.classList.toggle('story-arrival', Boolean(renderer && scrollStory.matches));
  story.classList.toggle('story-pending', scrollStory.matches && !renderer && !flightUnavailable);
  if (renderer || flightUnavailable || !scrollStory.matches) finishFlightLoading();
  requestStoryFrame();
}

function useStaticStory() {
  renderer = null;
  flightUnavailable = true;
  showStory(storyIndex);
  configureStory();
}

function loadFlight() {
  if (renderer || loadingFlight || flightUnavailable || !scrollStory.matches) return;
  if (!page.classList.contains('flight-loading')) {
    useStaticStory();
    return;
  }
  const deadline = window.setTimeout(useStaticStory, 10000);
  loadingFlight = import('./flight-scene.js?v=flight-lock-20261205')
    .then(({ createFlight, chapters }) => {
      if (flightUnavailable || !scrollStory.matches) return;
      renderer = { render: createFlight(flightHost), chapters };
      flightHost.querySelector('canvas').addEventListener('webglcontextlost', useStaticStory);
      configureStory();
      cancelAnimationFrame(storyFrame);
      updateStoryFromScroll();
    })
    .catch(useStaticStory)
    .finally(() => {
      window.clearTimeout(deadline);
      loadingFlight = null;
    });
}

storyChapters.forEach((chapter, index) => {
  bindTab(storyTabs, storyPanel, 'story-tab-' + index, chapter.label, index, goToStory);
});
window.addEventListener('scroll', requestStoryFrame, { passive: true });
window.addEventListener('resize', requestStoryFrame);
window.addEventListener('flight-loading-timeout', useStaticStory, { once: true });
scrollStory.addEventListener('change', () => { showStory(storyIndex); configureStory(); loadFlight(); });
showStory(0);
configureStory();
loadFlight();

const contactDialog = document.querySelector('#contact-dialog');
const contactForm = document.querySelector('#contact-form');
const contactStatus = document.querySelector('#contact-status');
const contactDirection = document.querySelector('#contact-direction');
directions.forEach(direction => {
  const option = element('option', direction.short);
  option.value = direction.short;
  contactDirection.append(option);
});
document.querySelector('#contact-open').addEventListener('click', () => contactDialog.showModal());
document.querySelector('#contact-close').addEventListener('click', () => contactDialog.close());
contactForm.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = contactForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  contactStatus.textContent = 'Отправляем заявку…';
  try {
    const fields = Object.fromEntries(new FormData(contactForm));
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields)
    });
    if (response.status === 503) {
      contactStatus.textContent = 'Форма пока не подключена. Связаться можно по телефону или e-mail в разделе «Контакты».';
      return;
    }
    if (!response.ok) throw new Error('Contact request failed');
    contactForm.reset();
    contactStatus.textContent = 'Заявка отправлена. Мы свяжемся с вами по указанному контакту.';
  } catch {
    contactStatus.textContent = 'Не удалось отправить заявку. Проверьте соединение и попробуйте ещё раз.';
  } finally {
    submit.disabled = false;
  }
});
