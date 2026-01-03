---
description: How to upload the Website Support Tools project to GitHub
---

# Uploading to GitHub

Follow these steps to upload your local project to a new GitHub repository.

## 1. Initialize Git Local Repository
Run the following commands in your project root (`WebsiteSupportTools`):

```bash
git init
git add .
git commit -m "Initial commit: Website Support Tools with Watermark enhancements"
```

## 2. Create a Repository on GitHub
1.  Go to [github.com/new](https://github.com/new).
2.  Name your repository (e.g., `WebsiteSupportTools`).
3.  Keep it Public or Private as per your preference.
4.  **Do NOT** initialize with a README, license, or .gitignore (we've already created the .gitignore).
5.  Click **Create repository**.

## 3. Link Local Repo to GitHub
Copy the URL of your new repository and run:

```bash
git remote add origin https://github.com/YOUR_USERNAME/WebsiteSupportTools.git
git branch -M main
git push -u origin main
```

> [!NOTE]
> If you have GitHub CLI installed, you can simply run:
> `gh repo create WebsiteSupportTools --public --source=. --remote=origin --push`
