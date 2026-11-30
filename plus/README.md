# Any Listen Plus

基于 [Any Listen](https://github.com/any-listen/any-listen) **v0.11.0 Web 服务版** 的增强包：多人共用、手机适配、播放体验和管理功能。
不改动上游源码，全部以「网关 + 前端注入脚本 + 构建产物补丁」的方式叠加在官方发布版上，升级前请先确认补丁能否适配新版本。

## 目录

| 路径 | 内容 |
| --- | --- |
| `web/mobile.js`、`web/mobile.css` | 前端增强脚本，由 nginx `sub_filter` 注入到页面 |
| `gateway/gw.js` | 多用户网关（Node.js，无依赖） |
| `gateway/daily.py` | 每日推荐生成脚本（Python 3，无依赖） |
| `gateway/*.example.json` | 网关配置与用户列表示例 |
| `patches/v0.11.0.json`、`patches/apply.js` | 对官方 v0.11.0 构建产物及音源加载扩展 lx-api-source-loader 0.1.7 的补丁（带 sha256 校验） |
| `deploy/` | systemd 服务与 nginx 配置示例 |
| `folia/` | Folia 详情页（Folia Major 歌词可视化移植）源码与构建脚本，见 [folia/README.md](./folia/README.md) |

## 功能

### 多用户与管理
- **Cloudflare Access 登录**：网关校验 Access JWT，管理员邮箱进入主实例，其他邮箱各自拥有独立的 Any Listen 实例（独立歌单、设置、播放队列）。
- **首次登录自助注册**：被 Access 放行但还没有账号的邮箱，第一次打开会要求设置用户名；用户名可随时在侧栏改（规则严格校验、保留名、防重名）。
- **按需启动 / 空闲休眠**：用户打开时才启动其实例，空闲一段时间（默认 15 分钟，可在管理页修改）自动停止，适合小内存 VPS。
- **用户管理页**（侧栏「用户管理」，弹窗打开，不打断播放）：人数上限、删除用户、踢下线（立即失效会话并停止实例）。
- **推送通知**：管理员可向全体或指定用户推送消息，支持「弹窗」「右下角提示」「主页推送」，24 小时内有效，可撤回；内容按纯文本显示。
- **主页公告**：管理员在用户管理页设置一条公告，显示在每个人的主页顶部。

### 播放体验
- **每台设备独立播放队列**：同一账号多台设备同时听歌互不干扰；侧栏可一键移除其他设备。
- **歌词同步校正**：扣除 WebAudio 输出延迟，并在偏差稳定超过阈值时自动重新对齐。
- **定时关闭**：10/15/20/25/30 分钟预设、自定义 1–720 分钟、「播完这首再关」；电脑端为播放栏里的原生风格时钟图标，鼠标悬停即弹出带动画的小菜单。
- **在线搜索播放进入播放历史**：从搜索结果播放的歌会加入播放历史，下一首按历史继续。
- **歌单内查找**：每个歌单工具栏的「歌曲查找」可在本歌单内按歌名/歌手/专辑搜索，直接播放或定位。
- **倍速重置**：倍速弹窗增加「重置 1.00x」，并禁用在倍速图标上滚轮误调速度。
- 新用户默认音量 50%、关闭「保持音高」。
- 扩展隔离上下文上限 5 → 12，可同时加载更多音源扩展。
- **音源竞速**：按音源顺序获取播放链接，当前音源 2.5 秒没响应就同时请求下一个，先拿到可用链接者胜；单个音源最长 9 秒，失败的音源降级 10 分钟；启动时各音源并行加载，冷启动后第一首不再等最慢的音源。
- **每日推荐**：每天 05:00（北京时间）按用户的播放历史和歌单，用 QQ 音乐「相似歌曲」生成 30 首没听过的歌（去伴奏/DJ/翻唱等，每位歌手最多 3 首），写入用户的「每日推荐」歌单；7 天未上线的用户跳过，回来打开时当场补上。不需要 AI 接口。
- **秒播 + 淡入淡出**：在线搜索和歌单里单击/双击立即切歌，首次点击即预取播放链接（链接缓存 120 秒）；短时间内重复点同一首只算一次，连续快速切歌以最后一首为准；切歌、暂停、继续都有固定 0.5 秒淡入淡出（后台页面不淡化）。
- **歌单秒切换**：歌单内容本地缓存，切换歌单立即显示，不再先闪出上一个歌单。
- **歌单管理**：排序、拖动调整歌曲顺序；心形与播放模式按钮即点即变。
- 在线搜索默认音源顺序：tx、wy、kg、kw、mg。
- **搜索结果自动加载**：在线搜索的歌曲和歌单结果滚到底时自动加载下一页（分页按钮仍可直接跳页）。
- **进度条副歌标记**：歌词来源给出副歌位置时（网易云 `/song/chorus`、酷狗 audio_climax，由账号音源服务 `/al-login/api/chorus` 查询并缓存），原版和 Folia 详情页的进度条在副歌起点画一道细刻度；QQ、酷我、咪咕和本地歌曲没有这个数据，不会猜。Folia 设置「显示」里可关闭（localStorage `al-chorus-mark`）。
- 歌曲没有歌手时，系统媒体面板、Folia 底栏显示「未知歌手」。
- 浏览器缓存一次性清理：脚本版本里的 `CLR` 变化时，每个浏览器自动清一次本站缓存。

### 界面
- **手机适配**：抽屉式侧栏、底部播放栏统一布局、详情页三行播放控制、视频式拖动进度条（拖动时显示时间）。
- **电脑端页面大小**：主界面默认 125%，侧栏可调 80–200%；歌曲详情页单独调节，互不影响。
- 详情页自下而上弹出，背景改为主题色渐变；进度条悬停显示时间。
- **安卓 / 手机 WebView 适配**：沉浸式透明状态栏、刘海/挖孔区域填充、详情页横屏全屏按钮。
- **主页**：侧栏第一项，显示公告、推送和歌单卡片；「我喜欢」为爱心图标、「每日推荐」为太阳图标，其他歌单可设一个 emoji 作为封面（不使用歌曲封面或自定义图片）；从主页打开的歌单点「返回」回到主页。

### Folia 详情页
- 歌曲详情页可切换为 [Folia Major](https://github.com/chthollyphile/folia-major)（chthollyphile，AGPL-3.0）的歌词可视化：14 种歌词视觉模式、多种背景、各模式设置面板、静态模式。
- **Folia / 原版** 随时切换，不影响播放；选择保存在 localStorage `al-detail-style`，未设置时手机默认原版、电脑默认 Folia。
- 按需加载：只有以 Folia 打开详情页才下载，GPU 模式（three.js / pixi）和 WebGL 背景再单独按需加载；关闭即卸载。缺少 bundle 钩子或加载失败时自动回退原版。
- 底栏增加喜欢、播放模式按钮和播放队列面板；设置里的「默认」同时重置背景设置。
- 构建与说明见 [folia/README.md](./folia/README.md)。

## 部署（Debian / Ubuntu 示例）

1. 按上游文档部署 Any Listen v0.11.0 到 `/opt/any-listen`，用 `anylisten` 用户运行，确认能正常打开。
2. 打补丁（先停服务）：
   ```bash
   systemctl stop any-listen
   node plus/patches/apply.js /opt/any-listen
   ```
   版本不符的文件会被跳过，原文件备份为 `*.orig`。
3. 前端脚本：把 `plus/web/*` 复制到 `/opt/any-listen-mobile/`，参考 `deploy/nginx.conf.example` 配置 nginx。每次改动脚本后把 `?v=` 加 1。
   Folia 详情页：`cd plus/folia && bash build.sh`，再把 `dist/` 复制为 `/opt/any-listen-mobile/folia/`（即 `/__m/folia/`）：
   ```bash
   rm -rf /opt/any-listen-mobile/folia && cp -r plus/folia/dist /opt/any-listen-mobile/folia
   ```
   不部署这一步也可以，详情页会自动使用原版。
4. 网关：
   ```bash
   useradd --system --no-create-home --home-dir /opt/al-gateway --shell /usr/sbin/nologin --user-group al-gw
   mkdir -p /opt/al-gateway /opt/al-gateway-root /opt/al-users
   install -m 755 plus/gateway/helper.js /opt/al-gateway-root/   # 代码目录归 root，网关用户不可写
   install -m 644 plus/gateway/gw.js plus/gateway/daily.py /opt/al-gateway-root/
   cp plus/gateway/config.example.json /opt/al-gateway/config.json   # 填 Access 团队域名、AUD、管理员邮箱
   cp plus/gateway/users.example.json /opt/al-gateway/users.json     # 填管理员实例的 Any Listen 密码
   mkdir -p /opt/al-gateway/daily && chown -R al-gw:al-gw /opt/al-gateway && chown root:root /opt/al-gateway/daily && chmod 755 /opt/al-gateway/daily
   install -m 440 plus/deploy/sudoers.al-gw /etc/sudoers.d/al-gw && visudo -cf /etc/sudoers.d/al-gw
   cp plus/deploy/*.service plus/deploy/*.timer /etc/systemd/system/ && systemctl daemon-reload
   systemctl enable --now al-gateway
   systemctl enable --now al-daily.timer   # 每日推荐
   ```
   网关以低权限用户 `al-gw` 运行，需要 root 的操作（建/删播放器、启停服务、每日推荐）只能通过 `helper.js` 的固定命令完成；`node` 可执行文件须归 root 所有。
   管理员实例监听 9500（原 `any-listen` 服务），其他用户实例从 9501 起，由网关自动创建 `any-listen-u@<id>` 服务。
5. Cloudflare：用 Tunnel 把域名指向本机 nginx，并建一个 Access 应用，在策略里放行要使用的邮箱（可开启邮箱验证码、Google、GitHub 登录）。网关只信任 Access 签发的 JWT。

> 注意：不要让 CDN 缓存音频；补丁过的 `indexBzjGy48v.js` 需以 `no-cache` 提供，修改后记得清除 CDN 缓存。

## 许可

Folia 详情页包含 [Folia Major](https://github.com/chthollyphile/folia-major)（chthollyphile 及贡献者，AGPL-3.0）的代码，见 [folia/README.md](./folia/README.md)。


与上游相同：AGPL-3.0 并附加「未经原作者书面许可禁止商用」条款，详见根目录 [LICENSE](../LICENSE)。感谢 Any Listen 作者。
