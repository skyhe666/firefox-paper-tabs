# 留页 · ChatGPT 回答摘录

[![插件版本](https://img.shields.io/github/manifest-json/v/skyhe666/firefox-paper-tabs?label=version)](manifest.json)
[![Chrome 121+](https://img.shields.io/badge/Chrome-121%2B-137333?logo=googlechrome&logoColor=white)](#安装试用)
[![Firefox 142+](https://img.shields.io/badge/Firefox-142%2B-C24914?logo=firefoxbrowser&logoColor=white)](#安装试用)

留页是一个支持 Firefox 和 Chrome 的浏览器扩展。在 ChatGPT 对话里遇到值得反复参考的回答，可以把整条回答或选中的段落存进摘录库。改论文时，可以一边看原对话，一边在浮窗里翻回之前的建议，也可以把某条摘录单独打开成标签页。

![留页浮窗展示 ChatGPT 示例回答、摘录正文与随手笔记](docs/screenshot.png)

## 主要功能

- **提取回答** · 一键保存整条回答，也可以只摘录选中的文字。保留公式、表格、代码块和链接。
- **随手回看** · 在当前 ChatGPT 页面打开可拖动、可收起的浮窗，也可以为某条摘录打开独立阅读标签页。
- **编辑和补记** · 修改摘录正文，或另写一份笔记。需要回看最初的内容时，点「恢复原文」再保存，笔记仍会保留。
- **整理摘录** · 按标题、正文或笔记搜索，支持重命名、复制和删除。每条摘录都带有返回原对话的入口。

## 安装试用

在 GitHub 仓库点 **Code → Download ZIP** 并解压，也可以克隆仓库。两个浏览器都使用这份源码。

- **Chrome 121 或更新版本** · 打开 `chrome://extensions`，开启「开发者模式」，点「加载已解压的扩展程序」，选择包含 [manifest.json](manifest.json) 的整个目录。
- **Firefox 142 或更新版本** · 打开 `about:debugging#/runtime/this-firefox`，点「临时载入附加组件」，选择 [manifest.json](manifest.json)。

打开或刷新 [ChatGPT](https://chatgpt.com/) 对话。在回答下方点「提取到浮窗」。如果先选中回答里的内容，按钮会变成「提取选中段落」。要回看旧摘录，从浏览器工具栏的扩展菜单打开「留页 · 回答摘录」。点「在标签页打开」可以把当前摘录留在单独一页。

临时加载的扩展会在 Firefox 重启时卸载。日常使用可以安装经 Mozilla 签名的 `.xpi`，本仓库提供用于开发和试用的源码。

## 数据和支持范围

摘录、笔记及原对话链接保存在当前浏览器配置的扩展本地存储中。Chrome 和 Firefox 各自保存摘录。扩展仅在 ChatGPT 网页版插入摘录入口。需要联网加载的图片会略过，有替代文字时会保留相应文字。

源码可直接加载。摘录采集与内容整理在 [capture.js](capture.js) 和 [snapshot.js](snapshot.js)，浮窗在 [floating.js](floating.js)，独立阅读页在 [reader.html](reader.html)。
