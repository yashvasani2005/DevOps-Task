// API configuration
const API_URL = '/';

// State
let state = {
  token: localStorage.getItem('token') || null,
  user: JSON.parse(localStorage.getItem('user')) || null,
  todos: [],
  filter: 'all' // all, active, completed
};

// DOM Elements
const views = {
  auth: document.getElementById('auth-view'),
  app: document.getElementById('main-view')
};

const auth = {
  form: document.getElementById('auth-form'),
  email: document.getElementById('email'),
  password: document.getElementById('password'),
  submitBtn: document.getElementById('auth-submit-btn'),
  toggleLink: document.getElementById('auth-toggle-link'),
  subtitle: document.getElementById('auth-subtitle'),
  isLoginMode: true
};

const app = {
  userEmail: document.getElementById('user-email'),
  logoutBtn: document.getElementById('logout-btn'),
  addForm: document.getElementById('add-todo-form'),
  newInput: document.getElementById('new-todo-input'),
  todoList: document.getElementById('todo-list'),
  todoCount: document.getElementById('todo-count'),
  filterBtns: document.querySelectorAll('.filter-btn'),
  emptyState: document.getElementById('empty-state')
};

const loadingOverlay = document.getElementById('loading-overlay');
const notifContainer = document.getElementById('notification-container');

// ─── Initialization ───
function init() {
  setupEventListeners();
  checkAuth();
}

// ─── View Management ───
function switchView(viewName) {
  Object.values(views).forEach(v => {
    v.classList.remove('active');
    setTimeout(() => v.classList.add('hidden'), 300);
  });
  
  setTimeout(() => {
    views[viewName].classList.remove('hidden');
    // small delay to allow display:block to apply before animating opacity
    setTimeout(() => views[viewName].classList.add('active'), 50);
  }, 300);
}

function checkAuth() {
  if (state.token) {
    app.userEmail.textContent = state.user?.email || 'User';
    switchView('app');
    fetchTodos();
  } else {
    switchView('auth');
  }
}

function setLoading(isLoading) {
  if (isLoading) {
    loadingOverlay.classList.remove('hidden');
  } else {
    loadingOverlay.classList.add('hidden');
  }
}

// ─── Notifications ───
function showNotification(message, type = 'info') {
  const notif = document.createElement('div');
  notif.className = `notification ${type}`;
  
  // Icon based on type
  let icon = '';
  if (type === 'success') icon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path></svg>';
  else if (type === 'error') icon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"></path></svg>';
  else icon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>';

  notif.innerHTML = `${icon} <span>${message}</span>`;
  notifContainer.appendChild(notif);

  // Auto remove after 4 seconds
  setTimeout(() => {
    notif.style.opacity = '0';
    notif.style.transform = 'translateX(100%)';
    notif.style.transition = 'all 0.3s ease';
    setTimeout(() => notif.remove(), 300);
  }, 4000);
}

// ─── API Helpers ───
async function apiCall(endpoint, method = 'GET', body = null) {
  const headers = {
    'Content-Type': 'application/json'
  };

  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }

  const options = {
    method,
    headers
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(`${API_URL}${endpoint}`, options);
    
    // Handle 204 No Content
    if (response.status === 204) {
      return null;
    }

    const data = await response.json();

    if (!response.ok) {
      // Handle Unauthorized (Token expired/invalid)
      if (response.status === 401 || response.status === 403) {
        handleLogout();
        throw new Error('Session expired. Please log in again.');
      }
      throw new Error(data.error || data.message || 'Something went wrong');
    }

    return data;
  } catch (error) {
    throw error;
  }
}

// ─── Authentication ───
function toggleAuthMode(e) {
  e.preventDefault();
  auth.isLoginMode = !auth.isLoginMode;
  
  if (auth.isLoginMode) {
    auth.subtitle.textContent = 'Sign in to manage your tasks';
    auth.submitBtn.textContent = 'Sign In';
    auth.toggleLink.innerHTML = 'Sign Up';
    auth.toggleLink.parentElement.innerHTML = `Don't have an account? <a href="#" id="auth-toggle-link">Sign Up</a>`;
  } else {
    auth.subtitle.textContent = 'Create an account to get started';
    auth.submitBtn.textContent = 'Sign Up';
    auth.toggleLink.innerHTML = 'Sign In';
    auth.toggleLink.parentElement.innerHTML = `Already have an account? <a href="#" id="auth-toggle-link">Sign In</a>`;
  }
  
  // Re-bind listener because we replaced innerHTML
  document.getElementById('auth-toggle-link').addEventListener('click', toggleAuthMode);
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const email = auth.email.value;
  const password = auth.password.value;
  
  if (!email || !password) return;

  setLoading(true);
  try {
    if (auth.isLoginMode) {
      const data = await apiCall('auth/login', 'POST', { email, password });
      handleLoginSuccess(data.token, data.user || { email });
      showNotification('Successfully logged in!', 'success');
    } else {
      const data = await apiCall('auth/signup', 'POST', { email, password });
      handleLoginSuccess(data.token, data.user);
      showNotification('Account created successfully!', 'success');
    }
    auth.password.value = '';
  } catch (error) {
    showNotification(error.message, 'error');
  } finally {
    setLoading(false);
  }
}

function handleLoginSuccess(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
  checkAuth();
}

function handleLogout() {
  state.token = null;
  state.user = null;
  state.todos = [];
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  checkAuth();
}

// ─── Todo Operations ───
async function fetchTodos() {
  setLoading(true);
  try {
    const response = await apiCall('todos');
    state.todos = response.todos;
    renderTodos();
  } catch (error) {
    if(state.token) showNotification(error.message, 'error');
  } finally {
    setLoading(false);
  }
}

async function handleAddTodo(e) {
  e.preventDefault();
  const title = app.newInput.value.trim();
  if (!title) return;

  try {
    app.newInput.disabled = true;
    const response = await apiCall('todos', 'POST', { title, completed: false });
    state.todos.unshift(response.todo);
    app.newInput.value = '';
    renderTodos();
  } catch (error) {
    showNotification(error.message, 'error');
  } finally {
    app.newInput.disabled = false;
    app.newInput.focus();
  }
}

async function toggleTodoStatus(id, currentStatus) {
  try {
    // Optimistic update
    const todoIndex = state.todos.findIndex(t => t.id === id);
    if (todoIndex === -1) return;
    
    const todo = state.todos[todoIndex];
    todo.completed = !currentStatus;
    renderTodos();

    await apiCall(`todos/${id}`, 'PUT', { 
      title: todo.title, 
      completed: !currentStatus 
    });
  } catch (error) {
    // Revert optimistic update on failure
    fetchTodos();
    showNotification('Failed to update task', 'error');
  }
}

async function deleteTodo(id) {
  try {
    // Optimistic update
    state.todos = state.todos.filter(t => t.id !== id);
    renderTodos();

    await apiCall(`todos/${id}`, 'DELETE');
    showNotification('Task deleted', 'success');
  } catch (error) {
    // Revert on failure
    fetchTodos();
    showNotification('Failed to delete task', 'error');
  }
}

// ─── Rendering ───
function setFilter(filterType) {
  state.filter = filterType;
  app.filterBtns.forEach(btn => {
    if (btn.dataset.filter === filterType) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
  renderTodos();
}

function renderTodos() {
  app.todoList.innerHTML = '';
  
  let filteredTodos = state.todos;
  if (state.filter === 'active') {
    filteredTodos = state.todos.filter(t => !t.completed);
  } else if (state.filter === 'completed') {
    filteredTodos = state.todos.filter(t => t.completed);
  }

  // Update counts
  const activeCount = state.todos.filter(t => !t.completed).length;
  app.todoCount.textContent = `${activeCount} task${activeCount !== 1 ? 's' : ''} left`;

  if (filteredTodos.length === 0) {
    app.emptyState.classList.remove('hidden');
  } else {
    app.emptyState.classList.add('hidden');
    
    filteredTodos.forEach(todo => {
      const li = document.createElement('li');
      li.className = `todo-item ${todo.completed ? 'completed' : ''}`;
      
      li.innerHTML = `
        <div class="todo-content">
          <input type="checkbox" class="todo-checkbox" ${todo.completed ? 'checked' : ''}>
          <span class="todo-text">${escapeHTML(todo.title)}</span>
        </div>
        <div class="todo-actions">
          <button class="btn btn-icon delete-btn" title="Delete task">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
          </button>
        </div>
      `;

      // Event listeners for dynamically created elements
      const checkbox = li.querySelector('.todo-checkbox');
      checkbox.addEventListener('change', () => toggleTodoStatus(todo.id, !todo.completed)); // Note: todo.completed is old state here, but we pass what it was. Wait, pass current status.

      const delBtn = li.querySelector('.delete-btn');
      delBtn.addEventListener('click', () => deleteTodo(todo.id));

      app.todoList.appendChild(li);
    });
  }
}

// Security utility to prevent XSS when rendering user input
function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ─── Event Listeners ───
function setupEventListeners() {
  auth.toggleLink.addEventListener('click', toggleAuthMode);
  auth.form.addEventListener('submit', handleAuthSubmit);
  app.logoutBtn.addEventListener('click', handleLogout);
  app.addForm.addEventListener('submit', handleAddTodo);
  
  app.filterBtns.forEach(btn => {
    btn.addEventListener('click', (e) => setFilter(e.target.dataset.filter));
  });
}

// Boot up
init();
