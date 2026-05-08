class GitHubManager {
    constructor() {
        this.token = localStorage.getItem('github_token');
        this.user = null;
        this.repos = [];
        this.selectedRepo = null;

        this.init();
    }

    init() {
        this.bindEvents();
        if (this.token) {
            this.connect();
        }
    }

    bindEvents() {
        document.getElementById('connect-btn').addEventListener('click', () => this.connectWithToken());
        document.getElementById('disconnect-btn').addEventListener('click', () => this.disconnect());
        document.getElementById('create-repo-form').addEventListener('submit', (e) => this.createRepository(e));
        document.getElementById('refresh-repos').addEventListener('click', () => this.loadRepositories());
        document.getElementById('repo-search').addEventListener('input', (e) => this.filterRepos(e.target.value));
        document.querySelector('.modal-close').addEventListener('click', () => this.closeModal());
    }

    async apiRequest(endpoint, options = {}) {
        const url = `https://api.github.com${endpoint}`;
        const headers = {
            'Authorization': `Bearer ${this.token}`,
            'Accept': 'application/vnd.github.v3+json',
            'Content-Type': 'application/json',
            ...options.headers
        };

        const response = await fetch(url, { ...options, headers });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'API request failed');
        }

        if (response.status === 204) return null;
        return response.json();
    }

    async connectWithToken() {
        const tokenInput = document.getElementById('github-token');
        const token = tokenInput.value.trim();

        if (!token) {
            this.showToast('Please enter a GitHub token', 'error');
            return;
        }

        this.token = token;
        await this.connect();
    }

    async connect() {
        try {
            this.user = await this.apiRequest('/user');
            localStorage.setItem('github_token', this.token);

            document.getElementById('user-avatar').innerHTML = `<img src="${this.user.avatar_url}" alt="Avatar">`;
            document.getElementById('user-name').textContent = `@${this.user.login}`;
            document.getElementById('user-info').classList.remove('hidden');
            document.getElementById('github-token').parentElement.classList.add('hidden');

            document.getElementById('create-repo-section').classList.remove('hidden');
            document.getElementById('repos-section').classList.remove('hidden');

            this.showToast(`Connected as ${this.user.login}`);
            this.loadRepositories();
        } catch (error) {
            this.showToast(error.message, 'error');
            this.token = null;
            localStorage.removeItem('github_token');
        }
    }

    disconnect() {
        this.token = null;
        this.user = null;
        this.repos = [];
        localStorage.removeItem('github_token');

        document.getElementById('user-info').classList.add('hidden');
        document.getElementById('github-token').parentElement.classList.remove('hidden');
        document.getElementById('github-token').value = '';
        document.getElementById('create-repo-section').classList.add('hidden');
        document.getElementById('repos-section').classList.add('hidden');
        document.getElementById('repo-details-section').classList.add('hidden');

        this.showToast('Disconnected');
    }

    async createRepository(e) {
        e.preventDefault();

        const name = document.getElementById('repo-name').value.trim();
        const description = document.getElementById('repo-description').value.trim();
        const isPrivate = document.getElementById('repo-visibility').value === 'private';
        const autoInit = document.getElementById('repo-readme').checked;
        const gitignore = document.getElementById('repo-gitignore').checked ? 'Node' : null;
        const license = document.getElementById('repo-license').checked ? 'mit' : null;

        try {
            const repo = await this.apiRequest('/user/repos', {
                method: 'POST',
                body: JSON.stringify({
                    name,
                    description,
                    private: isPrivate,
                    auto_init: autoInit,
                    gitignore_template: gitignore,
                    license_template: license
                })
            });

            this.showToast(`Repository "${repo.name}" created successfully!`);
            document.getElementById('create-repo-form').reset();
            this.loadRepositories();
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    }

    async loadRepositories() {
        try {
            this.repos = await this.apiRequest('/user/repos?sort=updated&per_page=100');
            this.renderRepositories(this.repos);
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    }

    renderRepositories(repos) {
        const container = document.getElementById('repos-list');

        if (repos.length === 0) {
            container.innerHTML = '<p style="color: #8892b0;">No repositories found.</p>';
            return;
        }

        container.innerHTML = repos.map(repo => `
            <div class="repo-item" data-repo="${repo.full_name}">
                <div class="repo-header">
                    <a href="${repo.html_url}" target="_blank" class="repo-name">${repo.name}</a>
                    <span class="repo-visibility ${repo.private ? 'private' : ''}">${repo.private ? 'Private' : 'Public'}</span>
                </div>
                <p class="repo-description">${repo.description || 'No description'}</p>
                <div class="repo-stats">
                    <span>⭐ ${repo.stargazers_count}</span>
                    <span>🍴 ${repo.forks_count}</span>
                    <span>📝 ${repo.language || 'N/A'}</span>
                    <span>Updated ${this.formatDate(repo.updated_at)}</span>
                </div>
                <div class="repo-actions">
                    <button class="btn btn-secondary" onclick="app.showRepoSettings('${repo.full_name}')">Settings</button>
                    <button class="btn btn-secondary" onclick="app.cloneRepo('${repo.clone_url}')">Clone URL</button>
                    <button class="btn btn-danger" onclick="app.confirmDeleteRepo('${repo.full_name}')">Delete</button>
                </div>
            </div>
        `).join('');
    }

    filterRepos(query) {
        const filtered = this.repos.filter(repo =>
            repo.name.toLowerCase().includes(query.toLowerCase()) ||
            (repo.description && repo.description.toLowerCase().includes(query.toLowerCase()))
        );
        this.renderRepositories(filtered);
    }

    async showRepoSettings(fullName) {
        try {
            const repo = await this.apiRequest(`/repos/${fullName}`);
            this.selectedRepo = repo;

            const detailsSection = document.getElementById('repo-details-section');
            detailsSection.classList.remove('hidden');

            document.getElementById('repo-details').innerHTML = `
                <div class="detail-group">
                    <label>Repository Name</label>
                    <input type="text" id="edit-repo-name" value="${repo.name}">
                </div>
                <div class="detail-group">
                    <label>Description</label>
                    <input type="text" id="edit-repo-description" value="${repo.description || ''}">
                </div>
                <div class="detail-group">
                    <label>Visibility</label>
                    <select id="edit-repo-visibility">
                        <option value="public" ${!repo.private ? 'selected' : ''}>Public</option>
                        <option value="private" ${repo.private ? 'selected' : ''}>Private</option>
                    </select>
                </div>
                <div class="detail-group">
                    <label>Default Branch</label>
                    <input type="text" id="edit-repo-branch" value="${repo.default_branch}">
                </div>
                <div class="detail-group">
                    <label>Homepage URL</label>
                    <input type="text" id="edit-repo-homepage" value="${repo.homepage || ''}">
                </div>
                <div class="checkbox-group" style="margin-bottom: 20px;">
                    <label>
                        <input type="checkbox" id="edit-repo-issues" ${repo.has_issues ? 'checked' : ''}> Issues
                    </label>
                    <label>
                        <input type="checkbox" id="edit-repo-wiki" ${repo.has_wiki ? 'checked' : ''}> Wiki
                    </label>
                    <label>
                        <input type="checkbox" id="edit-repo-projects" ${repo.has_projects ? 'checked' : ''}> Projects
                    </label>
                </div>
                <button class="btn btn-primary" onclick="app.updateRepository()">Save Changes</button>
                <button class="btn btn-secondary" onclick="app.closeRepoDetails()">Cancel</button>

                <div class="danger-zone">
                    <h3>Danger Zone</h3>
                    <p style="margin-bottom: 15px; color: #8892b0;">These actions are irreversible.</p>
                    <button class="btn btn-danger" onclick="app.confirmDeleteRepo('${repo.full_name}')">Delete Repository</button>
                    <button class="btn btn-secondary" onclick="app.transferRepo('${repo.full_name}')" style="margin-left: 10px;">Transfer Ownership</button>
                </div>
            `;

            detailsSection.scrollIntoView({ behavior: 'smooth' });
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    }

    async updateRepository() {
        if (!this.selectedRepo) return;

        const updates = {
            name: document.getElementById('edit-repo-name').value,
            description: document.getElementById('edit-repo-description').value,
            private: document.getElementById('edit-repo-visibility').value === 'private',
            default_branch: document.getElementById('edit-repo-branch').value,
            homepage: document.getElementById('edit-repo-homepage').value,
            has_issues: document.getElementById('edit-repo-issues').checked,
            has_wiki: document.getElementById('edit-repo-wiki').checked,
            has_projects: document.getElementById('edit-repo-projects').checked
        };

        try {
            await this.apiRequest(`/repos/${this.selectedRepo.full_name}`, {
                method: 'PATCH',
                body: JSON.stringify(updates)
            });

            this.showToast('Repository updated successfully!');
            this.loadRepositories();
            this.closeRepoDetails();
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    }

    closeRepoDetails() {
        document.getElementById('repo-details-section').classList.add('hidden');
        this.selectedRepo = null;
    }

    cloneRepo(cloneUrl) {
        navigator.clipboard.writeText(`git clone ${cloneUrl}`);
        this.showToast('Clone command copied to clipboard!');
    }

    confirmDeleteRepo(fullName) {
        document.getElementById('modal-body').innerHTML = `
            <h3 style="color: #ff4757; margin-bottom: 20px;">Delete Repository</h3>
            <p style="margin-bottom: 15px;">Are you sure you want to delete <strong>${fullName}</strong>?</p>
            <p style="margin-bottom: 20px; color: #8892b0;">This action cannot be undone. All issues, pull requests, and settings will be permanently deleted.</p>
            <p style="margin-bottom: 15px;">Type the repository name to confirm:</p>
            <input type="text" id="confirm-repo-name" placeholder="${fullName.split('/')[1]}" style="width: 100%; padding: 10px; margin-bottom: 20px; border: 1px solid #ff4757; border-radius: 6px; background: rgba(0,0,0,0.3); color: #fff;">
            <div style="display: flex; gap: 10px;">
                <button class="btn btn-danger" onclick="app.deleteRepository('${fullName}')">Delete</button>
                <button class="btn btn-secondary" onclick="app.closeModal()">Cancel</button>
            </div>
        `;
        document.getElementById('modal').classList.remove('hidden');
    }

    async deleteRepository(fullName) {
        const confirmInput = document.getElementById('confirm-repo-name');
        const repoName = fullName.split('/')[1];

        if (confirmInput.value !== repoName) {
            this.showToast('Repository name does not match', 'error');
            return;
        }

        try {
            await this.apiRequest(`/repos/${fullName}`, { method: 'DELETE' });
            this.showToast(`Repository "${repoName}" deleted`);
            this.closeModal();
            this.closeRepoDetails();
            this.loadRepositories();
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    }

    transferRepo(fullName) {
        document.getElementById('modal-body').innerHTML = `
            <h3 style="margin-bottom: 20px;">Transfer Repository</h3>
            <p style="margin-bottom: 15px;">Transfer <strong>${fullName}</strong> to another user or organization.</p>
            <div class="form-group">
                <label>New Owner Username:</label>
                <input type="text" id="transfer-owner" placeholder="username or organization">
            </div>
            <div style="display: flex; gap: 10px; margin-top: 20px;">
                <button class="btn btn-primary" onclick="app.executeTransfer('${fullName}')">Transfer</button>
                <button class="btn btn-secondary" onclick="app.closeModal()">Cancel</button>
            </div>
        `;
        document.getElementById('modal').classList.remove('hidden');
    }

    async executeTransfer(fullName) {
        const newOwner = document.getElementById('transfer-owner').value.trim();

        if (!newOwner) {
            this.showToast('Please enter a username', 'error');
            return;
        }

        try {
            await this.apiRequest(`/repos/${fullName}/transfer`, {
                method: 'POST',
                body: JSON.stringify({ new_owner: newOwner })
            });

            this.showToast(`Transfer initiated to ${newOwner}`);
            this.closeModal();
            this.loadRepositories();
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    }

    closeModal() {
        document.getElementById('modal').classList.add('hidden');
    }

    showToast(message, type = 'success') {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.className = `toast ${type}`;
        toast.classList.remove('hidden');

        setTimeout(() => {
            toast.classList.add('hidden');
        }, 3000);
    }

    formatDate(dateString) {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        if (diffDays === 0) return 'today';
        if (diffDays === 1) return 'yesterday';
        if (diffDays < 30) return `${diffDays} days ago`;
        if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
        return `${Math.floor(diffDays / 365)} years ago`;
    }
}

const app = new GitHubManager();
