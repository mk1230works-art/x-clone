const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// DOM refs
const authSection = document.getElementById('auth-section');
const mainSection = document.getElementById('main-section');
const authForm = document.getElementById('auth-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const authBtn = document.getElementById('auth-btn');
const authError = document.getElementById('auth-error');
const logoutBtn = document.getElementById('logout-btn');
const userEmailEl = document.getElementById('user-email');
const postContent = document.getElementById('post-content');
const charCount = document.getElementById('char-count');
const postBtn = document.getElementById('post-btn');
const postError = document.getElementById('post-error');
const timeline = document.getElementById('timeline');
const tabs = document.querySelectorAll('.tab');

let mode = 'login'; // 'login' | 'signup'

// タブ切り替え
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    mode = tab.dataset.tab;
    authBtn.textContent = mode === 'login' ? 'ログイン' : '登録';
    authError.textContent = '';
  });
});

// 認証フォーム送信
authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authError.textContent = '';
  authBtn.disabled = true;

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  let result;
  if (mode === 'login') {
    result = await supabase.auth.signInWithPassword({ email, password });
  } else {
    result = await supabase.auth.signUp({ email, password });
  }

  authBtn.disabled = false;

  if (result.error) {
    authError.textContent = result.error.message;
    return;
  }

  if (mode === 'signup' && !result.data.session) {
    authError.style.color = '#00ba7c';
    authError.textContent = '確認メールを送信しました。メールを確認してください。';
  }
});

// 文字数カウント
postContent.addEventListener('input', () => {
  const len = postContent.value.length;
  charCount.textContent = `${len} / 280`;
  charCount.style.color = len > 260 ? '#f4212e' : '#71767b';
});

// 投稿
postBtn.addEventListener('click', async () => {
  const content = postContent.value.trim();
  if (!content) return;

  postBtn.disabled = true;
  postError.textContent = '';

  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from('posts').insert({ content, user_id: user.id });

  postBtn.disabled = false;

  if (error) {
    postError.textContent = error.message;
    return;
  }

  postContent.value = '';
  charCount.textContent = '0 / 280';
});

// ログアウト
logoutBtn.addEventListener('click', async () => {
  await supabase.auth.signOut();
});

// タイムライン読み込み
async function loadPosts() {
  timeline.innerHTML = '<div class="loading">読み込み中...</div>';
  const { data, error } = await supabase
    .from('posts')
    .select('id, content, created_at, user_id')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    timeline.innerHTML = `<div class="loading">${error.message}</div>`;
    return;
  }

  renderPosts(data);
}

function renderPosts(posts) {
  if (!posts.length) {
    timeline.innerHTML = '<div class="loading">まだ投稿がありません</div>';
    return;
  }

  timeline.innerHTML = posts.map(post => {
    const date = new Date(post.created_at).toLocaleString('ja-JP');
    const userId = post.user_id.slice(0, 8) + '...';
    return `
      <div class="post-item">
        <div class="post-meta">${userId} &middot; ${date}</div>
        <div class="post-content">${escapeHtml(post.content)}</div>
      </div>
    `;
  }).join('');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// リアルタイム更新
function subscribeRealtime() {
  supabase.channel('posts-channel')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, () => {
      loadPosts();
    })
    .subscribe();
}

// 認証状態監視
supabase.auth.onAuthStateChange((event, session) => {
  if (session) {
    userEmailEl.textContent = session.user.email;
    authSection.classList.add('hidden');
    mainSection.classList.remove('hidden');
    loadPosts();
    subscribeRealtime();
  } else {
    authSection.classList.remove('hidden');
    mainSection.classList.add('hidden');
    timeline.innerHTML = '';
  }
});
