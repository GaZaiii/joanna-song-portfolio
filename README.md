# 摄影作品集网站

这是一个摄影作品集加本地上传服务：头像、个人介绍和作品入口始终在一个页面内，作品详情通过点击打开；上传页会把大图自动处理成适合网页展示的高质量 WebP。直接双击 `index.html` 仍可查看静态原型，但上传功能需要通过 Node 服务启动。

## 页面结构

- `index.html`：头像、个人介绍、联系方式、主题选择器和作品入口。
- `script.js`：作品数据、主题切换和项目预览。所有文本通过 DOM API 写入，避免把内容当作 HTML 执行。
- `styles.css`：四套主题色、单屏布局，以及桌面端和移动端规则。
- `PRODUCT.md`：本次改版的产品边界、内容原则和安全约束。
- `DESIGN.md`：最终的视觉方向与维护决策。
- `server.js`：上传接口、图片缩放、元数据保存和安全响应头。
- `data/photos.json`：上传项目的元数据（运行后自动生成，不提交到 Git）。

## 你最常会修改的地方

1. **姓名与联系方式**：在 `index.html` 中搜索 `JOANNA SONG` 和 `JoannaSoong@outlook.com`，替换为自己的名字和邮箱。
2. **头像**：把头像放到 `assets/images/avatar.webp`，然后在 `styles.css` 的 `.portrait` 中加入 `background-image: url('assets/images/avatar.webp')` 和 `background-size: cover`。
3. **作品内容**：打开 `script.js`，`projects` 数组中的每一项都包含 `title`、`meta`、`description` 和 `image`。
4. **替换照片**：把图片放进 `assets/images/`，在项目的 `image: ''` 填入路径，例如 `image: 'assets/images/work-01.webp'`。建议使用 WebP 或 JPEG，长边 2400px 以内，单张小于 900KB。
5. **主题色**：四套主题位于 `styles.css` 顶部。修改对应 `body[data-theme]` 中的颜色变量即可，不需要改布局。
6. **版式**：桌面端单屏结构由 `.site-shell` 控制；移动端规则在 `@media (max-width: 760px)`。

## 启动上传接口

```bash
npm install
cp .env.example .env
npm start
```

打开 `http://localhost:3000`，点击右上角“上传作品”。接口包括：

- `GET /health`：服务健康检查。
- `GET /api/photos`：返回已上传项目。
- `POST /api/uploads`：上传 1—20 张图片，字段为 `title`、`meta`、`description`、`photos` 和可选的 `coverIndex`（从 0 开始的封面照片序号）。
- `PUT /api/photos/:id`：编辑已上传项目的文字内容或封面序号。
- `DELETE /api/photos/:id`：删除项目及其已处理的图片文件。

默认每张最多 30MB，输出长边最多 2400px、WebP 质量 88。服务默认不保留原图，`KEEP_ORIGINALS=true` 时原图会放在不公开的 `storage/originals/`。正式部署必须设置随机的 `UPLOAD_KEY` 并启用 HTTPS；不要把 `.env` 提交到 Git。

### 线上持久化（Cloudflare R2）

线上部署时设置 `.env.example` 中的四个 `R2_*` 变量后，服务会自动把处理后的 WebP 和 `photos.json` 写入 R2；未设置时仍使用本地磁盘，方便开发。R2 桶不需要公开，图片由同一 Node 服务通过 `/uploads/:filename` 读取。Render / Railway 的启动命令使用 `npm start`，健康检查路径使用 `/health`。

### Render 上线步骤

1. 将项目推送到 GitHub 私有仓库。
2. 在 Render 选择 **New → Blueprint**，连接仓库并使用 `render.yaml`。
3. 在 Cloudflare R2 创建私有 bucket 和 S3 API token，把四个 `R2_*` 值填入 Render 环境变量。
4. 等 Render 健康检查通过后，在域名注册商将 `joannasong.top` 的 DNS 按 Render 提供的记录配置。
5. 在 Render 环境变量中确认 `UPLOAD_KEY` 已生成；不要把它写进仓库或前端。

## 稳定与安全

- 网站没有账号、数据库、追踪代码、外部脚本或收集数据的表单，攻击面非常小。
- 联系方式使用 `mailto:`，由访客自己的邮件软件发送，不会把信息交给第三方表单服务。
- 发布后请始终启用 HTTPS，并只从可信来源更新代码；不要把密码或 API 密钥写进前端文件。
- 图片上传前保留原始备份，并在发布版本去除 GPS 等 EXIF 位置信息。

## 发布前检查

在手机和电脑上分别打开页面，确认图片、链接和邮箱正确；然后用浏览器开发者工具的网络面板检查没有失败的资源请求。
