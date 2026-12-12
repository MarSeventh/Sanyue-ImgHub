/**
 * 背景图管理 Mixin
 * 用于统一管理页面背景图的加载和轮播逻辑
 */

import { mapGetters } from 'vuex'
import '@/styles/background.css'
import { getLocalAssetFallback, resolveAssetUrl, retryAssetImage } from '@/utils/assetCdn'

const WALLPAPER_ACTIVE_CLASS = 'wallpaper-active'
const WALLPAPER_CONTAINER_ACTIVE_CLASS = 'wallpaper-background-active'
const BACKGROUND_FADE_DURATION = 500

export default {
  data() {
    return {
      bingWallPaperIndex: 0,
      customWallPaperIndex: 0,
      backgroundInterval: null, // 存储轮播定时器
      // 存储初始化参数，用于主题切换时重新初始化
      backgroundInitParams: null,
      backgroundLoadGeneration: 0,
      backgroundCleanupTimer: null,
    }
  },
  computed: {
    ...mapGetters(['userConfig', 'bingWallPapers', 'useDarkMode']),
    bkInterval() {
      return this.userConfig?.bkInterval || 3000
    },
    bkOpacity() {
      return this.userConfig?.bkOpacity || 1
    },
    // 提供背景图片元素的模板
    backgroundImagesTemplate() {
      return `
        <img id="bg1" class="background-image1" alt="Background Image"/>
        <img id="bg2" class="background-image2" alt="Background Image"/>
      `
    },
    // 提供背景图片的CSS样式
    backgroundImagesStyles() {
      return `
        .background-image1 {
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          z-index: -1;
          pointer-events: none;
          opacity: 0;
          transition: opacity ${BACKGROUND_FADE_DURATION}ms ease-in-out, filter 0.3s ease, transform 4.2s ease-out;
          transform: scale(1);
          transform-origin: center center;
          will-change: opacity, transform;
          filter: var(--background-image-filter, brightness(1));
        }
        .background-image2 {
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          z-index: -1;
          pointer-events: none;
          opacity: 0;
          transition: opacity ${BACKGROUND_FADE_DURATION}ms ease-in-out, filter 0.3s ease, transform 4.2s ease-out;
          transform: scale(1);
          transform-origin: center center;
          will-change: opacity, transform;
          filter: var(--background-image-filter, brightness(1));
        }
      `
    }
  },

  watch: {
    // 监听深色模式切换
    useDarkMode(newVal, oldVal) {
      // 只有在值真正改变且已经初始化过背景时才平滑切换主题
      if (newVal !== oldVal && this.backgroundInitParams) {
        this.$nextTick(() => {
          this.smoothThemeTransition(
            this.backgroundInitParams.configKey,
            this.backgroundInitParams.containerSelector,
            this.backgroundInitParams.useDefaultBackground,
            this.backgroundInitParams.autoCreateElements
          )
        })
      }
    }
  },

  mounted() {
    // 动态注入背景图片的CSS样式
    this.injectBackgroundStyles()
  },

  beforeUnmount() {
    // 组件销毁前清除定时器
    if (this.backgroundInterval) {
      clearInterval(this.backgroundInterval)
    }
    // 立即清除背景图片，不使用过渡效果
    this.clearBackgroundImages(true)
    // 移除动态注入的样式
    this.removeBackgroundStyles()
  },

  methods: {
    /**
     * 动态注入背景图片样式
     */
    injectBackgroundStyles() {
      const styleId = 'background-manager-styles'
      if (!document.getElementById(styleId)) {
        const style = document.createElement('style')
        style.id = styleId
        style.textContent = this.backgroundImagesStyles
        document.head.appendChild(style)
      }
    },

    /**
     * 移除动态注入的样式
     */
    removeBackgroundStyles() {
      const styleId = 'background-manager-styles'
      const existingStyle = document.getElementById(styleId)
      if (existingStyle) {
        existingStyle.remove()
      }
    },

    /**
     * 同步页面壁纸状态。只有成功加载的壁纸才允许页面容器变为透明。
     * @param {boolean} active - 是否已有可显示的壁纸
     * @param {HTMLElement|null} container - 当前壁纸所在的页面容器
     */
    setWallpaperActive(active, container = null) {
      if (!document.body) return

      document.querySelectorAll(`.${WALLPAPER_CONTAINER_ACTIVE_CLASS}`).forEach((element) => {
        element.classList.remove(WALLPAPER_CONTAINER_ACTIVE_CLASS)
      })

      document.body.classList.toggle(WALLPAPER_ACTIVE_CLASS, active)
      if (active && container) {
        container.classList.add(WALLPAPER_CONTAINER_ACTIVE_CLASS)
      }
    },

    isBackgroundLoadCurrent(generation) {
      return generation === this.backgroundLoadGeneration
    },

    /**
     * 动态创建背景图片元素
     * @param {HTMLElement} container - 要插入背景图片的容器元素
     */
    createBackgroundElements(container) {
      if (!container) {
        console.warn('未提供有效的容器元素')
        return
      }

      // 检查是否已经存在背景图片元素
      if (document.getElementById('bg1') || document.getElementById('bg2')) {
        return
      }

      // 创建 bg1 元素
      const bg1 = document.createElement('img')
      bg1.id = 'bg1'
      bg1.className = 'background-image1'
      bg1.alt = 'Background Image'
      
      // 创建 bg2 元素
      const bg2 = document.createElement('img')
      bg2.id = 'bg2'
      bg2.className = 'background-image2'
      bg2.alt = 'Background Image'

      // 将元素插入到容器的开头
      container.insertBefore(bg1, container.firstChild)
      container.insertBefore(bg2, container.firstChild)
    },
    /**
     * 初始化背景图
     * @param {string} configKey - 用户配置中的背景图配置键名
     * @param {string} containerSelector - 容器选择器，用于设置透明背景
     * @param {boolean} useDefaultBackground - 是否使用默认背景图
     * @param {boolean} autoCreateElements - 是否自动创建背景元素
     */
    initializeBackground(configKey, containerSelector = '.login', useDefaultBackground = false, autoCreateElements = false) {
      // 如果全局壁纸开关关闭，直接清理背景并返回
      if (this.userConfig?.wallpaperEnabled === false) {
        this.clearBackgroundImages(true);
        return;
      }

      // 新页面在壁纸成功加载前保留自身底色，并使旧的异步加载结果失效
      this.backgroundLoadGeneration += 1
      this.setWallpaperActive(false)

      // 保存初始化参数，用于主题切换时重新初始化
      this.backgroundInitParams = {
        configKey,
        containerSelector,
        useDefaultBackground,
        autoCreateElements
      }

      // 如果需要自动创建元素且元素不存在，则创建
      const container = document.querySelector(containerSelector)
      this.prepareBackgroundContainer(container)

      if (autoCreateElements) {
        if (container && (!document.getElementById('bg1') || !document.getElementById('bg2'))) {
          this.createBackgroundElements(container)
        }
      }

      const bg1 = document.getElementById('bg1')
      const bg2 = document.getElementById('bg2')
      
      if (!bg1 || !bg2) {
        console.warn('背景图元素 #bg1 或 #bg2 未找到，请确保页面中包含这些元素或启用 autoCreateElements')
        return
      }

      const backgroundConfig = this.userConfig?.[configKey]

      if (backgroundConfig === 'bing') {
        this.setupBingWallpaper(bg1, bg2, containerSelector)
      } else if (Array.isArray(backgroundConfig) && backgroundConfig.length > 1) {
        this.setupCustomWallpaperCarousel(bg1, bg2, backgroundConfig, containerSelector)
      } else if (Array.isArray(backgroundConfig) && backgroundConfig.length === 1) {
        this.setupSingleCustomWallpaper(bg1, backgroundConfig[0], containerSelector)
      } else if (useDefaultBackground) {
        this.setupDefaultWallpaper(bg1, containerSelector)
      }
    },

    /**
     * 设置 Bing 壁纸轮播
     */
    setupBingWallpaper(bg1, bg2, containerSelector) {
      const loadGeneration = this.backgroundLoadGeneration
      this.$store.dispatch('fetchBingWallPapers').then(() => {
        if (!this.isBackgroundLoadCurrent(loadGeneration) || this.bingWallPapers.length === 0) return

        this.loadBackgroundImage(bg1, this.bingWallPapers[this.bingWallPaperIndex]?.url, containerSelector, true, loadGeneration)
        
        this.backgroundInterval = setInterval(() => {
          this.switchBingWallpaper(bg1, bg2, containerSelector)
        }, this.bkInterval)
      })
    },

    /**
     * 设置自定义壁纸轮播
     */
    setupCustomWallpaperCarousel(bg1, bg2, wallpapers, containerSelector) {
      this.loadBackgroundImage(bg1, wallpapers[this.customWallPaperIndex], containerSelector, true)
      
      this.backgroundInterval = setInterval(() => {
        this.switchCustomWallpaper(bg1, bg2, wallpapers, containerSelector)
      }, this.bkInterval)
    },

    /**
     * 设置单张自定义壁纸
     */
    setupSingleCustomWallpaper(bg1, wallpaperUrl, containerSelector) {
      this.loadBackgroundImage(bg1, wallpaperUrl, containerSelector)
    },

    /**
     * 设置默认壁纸
     */
    setupDefaultWallpaper(bg1, containerSelector) {
      // 根据当前深色模式状态选择背景图
      const isDark = this.useDarkMode
      const defaultImage = resolveAssetUrl(
        isDark
          ? require('@/assets/background.jpg')
          : require('@/assets/background-light.jpg')
      )
      
      this.loadBackgroundImage(bg1, defaultImage, containerSelector)
    },

    /**
     * 加载背景图片
     */
    loadBackgroundImage(imgElement, imageSrc, containerSelector, enableZoom = false, loadGeneration = this.backgroundLoadGeneration) {
      // 确保初始化时层级正确
      imgElement.style.zIndex = -1
      imgElement.style.opacity = 0
      this.prepareBackgroundMotion(imgElement, enableZoom)
      const container = document.querySelector(containerSelector)
      this.prepareBackgroundContainer(container)

      const showImage = () => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (!this.isBackgroundLoadCurrent(loadGeneration)) return

            imgElement.style.opacity = this.bkOpacity
            if (enableZoom) {
              imgElement.style.transform = 'scale(1.02)'
            }
            this.setWallpaperActive(true, container)
          })
        })
      }

      if (!imageSrc) {
        imgElement.removeAttribute('src')
        this.setWallpaperActive(false)
        return
      }

      const preload = new Image()
      preload.onload = () => {
        if (!this.isBackgroundLoadCurrent(loadGeneration)) return

        imgElement.onerror = retryAssetImage
        imgElement.src = imageSrc
        showImage()
      }
      preload.onerror = () => {
        if (!this.isBackgroundLoadCurrent(loadGeneration)) return

        const fallback = getLocalAssetFallback(imageSrc)
        if (fallback) {
          this.loadBackgroundImage(imgElement, fallback, containerSelector, enableZoom, loadGeneration)
          return
        }

        imgElement.style.opacity = 0
        imgElement.removeAttribute('src')
        this.setWallpaperActive(false)
        console.warn('背景图片加载失败，已保留页面原有背景')
      }
      preload.src = imageSrc
    },

    prepareBackgroundMotion(imgElement, enableZoom = false) {
      if (!imgElement) return

      const zoomDuration = Math.max(this.bkInterval + 1200, 4200)
      imgElement.style.transition = enableZoom
        ? `opacity ${BACKGROUND_FADE_DURATION}ms ease-in-out, filter 0.3s ease, transform ${zoomDuration}ms ease-out`
        : `opacity ${BACKGROUND_FADE_DURATION}ms ease-in-out, filter 0.3s ease, transform 0.3s ease`
      imgElement.style.transformOrigin = 'center center'
      imgElement.style.transform = 'scale(1)'
    },
    
    prepareBackgroundContainer(container) {
      if (!container) return

      const computedStyle = window.getComputedStyle(container)
      if (computedStyle.position === 'static') {
        container.style.position = 'relative'
      }

      if (computedStyle.zIndex === 'auto') {
        container.style.zIndex = '0'
      }

      container.style.isolation = 'isolate'
    },

    /**
     * 切换 Bing 壁纸
     */
    switchBingWallpaper(bg1, bg2, containerSelector) {
      if (this.bingWallPapers.length === 0) return

      const isBg1Current = bg1.style.opacity != 0
      const curBg = isBg1Current ? bg1 : bg2
      const nextBg = isBg1Current ? bg2 : bg1
      
      this.bingWallPaperIndex = (this.bingWallPaperIndex + 1) % this.bingWallPapers.length
      const nextUrl = this.bingWallPapers[this.bingWallPaperIndex]?.url
      const loadGeneration = this.backgroundLoadGeneration
      if (!nextUrl) return

      const preload = new Image()
      preload.onload = () => {
        if (!this.isBackgroundLoadCurrent(loadGeneration)) return

        // 新图成功加载后再调整层级，失败时继续显示当前壁纸
        curBg.style.zIndex = -2
        nextBg.style.zIndex = -1
        this.prepareBackgroundMotion(nextBg, true)
        nextBg.src = nextUrl
        
        // 稍微延迟 50ms，确保浏览器把新图渲染到 DOM 上且层级已更新
        setTimeout(() => {
          if (!this.isBackgroundLoadCurrent(loadGeneration)) return

          nextBg.style.opacity = this.bkOpacity // 新图直接在顶层优雅淡入
          nextBg.style.transform = 'scale(1.02)'
          this.setWallpaperActive(true, document.querySelector(containerSelector))
          
          // 等新图淡入完成后再隐藏旧图，避免过渡中露出底色
          setTimeout(() => { 
            if (!this.isBackgroundLoadCurrent(loadGeneration)) return
            curBg.style.opacity = 0 
            this.prepareBackgroundMotion(curBg, true)
          }, BACKGROUND_FADE_DURATION)
        }, 50)
      }
      preload.onerror = () => {
        if (this.isBackgroundLoadCurrent(loadGeneration)) {
          console.warn('下一张 Bing 壁纸加载失败，继续显示当前壁纸')
        }
      }
      preload.src = nextUrl
    },

    /**
     * 切换自定义壁纸
     */
    switchCustomWallpaper(bg1, bg2, wallpapers, containerSelector) {
      const isBg1Current = bg1.style.opacity != 0
      const curBg = isBg1Current ? bg1 : bg2
      const nextBg = isBg1Current ? bg2 : bg1
      
      this.customWallPaperIndex = (this.customWallPaperIndex + 1) % wallpapers.length
      const nextUrl = wallpapers[this.customWallPaperIndex]
      const loadGeneration = this.backgroundLoadGeneration
      if (!nextUrl) return

      const preload = new Image()
      preload.onload = () => {
        if (!this.isBackgroundLoadCurrent(loadGeneration)) return

        // 新图成功加载后再调整层级，失败时继续显示当前壁纸
        curBg.style.zIndex = -2
        nextBg.style.zIndex = -1
        this.prepareBackgroundMotion(nextBg, true)
        nextBg.src = nextUrl
        
        setTimeout(() => {
          if (!this.isBackgroundLoadCurrent(loadGeneration)) return

          nextBg.style.opacity = this.bkOpacity
          nextBg.style.transform = 'scale(1.02)'
          this.setWallpaperActive(true, document.querySelector(containerSelector))
          
          setTimeout(() => { 
            if (!this.isBackgroundLoadCurrent(loadGeneration)) return
            curBg.style.opacity = 0 
            this.prepareBackgroundMotion(curBg, true)
          }, BACKGROUND_FADE_DURATION)
        }, 50)
      }
      preload.onerror = () => {
        if (this.isBackgroundLoadCurrent(loadGeneration)) {
          console.warn('下一张自定义壁纸加载失败，继续显示当前壁纸')
        }
      }
      preload.src = nextUrl
    },

    /**
     * 清除背景轮播定时器
     */
    clearBackgroundInterval() {
      if (this.backgroundInterval) {
        clearInterval(this.backgroundInterval)
        this.backgroundInterval = null
      }
    },

    /**
     * 清除背景图片显示（带过渡效果）
     * @param {boolean} immediate - 是否立即清除，不使用过渡效果
     */
    clearBackgroundImages(immediate = false) {
      const bg1 = document.getElementById('bg1')
      const bg2 = document.getElementById('bg2')

      // 使尚未完成的预加载回调失效
      this.backgroundLoadGeneration += 1
      if (this.backgroundCleanupTimer) {
        clearTimeout(this.backgroundCleanupTimer)
        this.backgroundCleanupTimer = null
      }
      
      if (immediate) {
        this.setWallpaperActive(false)
        // 立即清除，不使用过渡效果
        if (bg1) {
          bg1.style.transition = 'none'
          bg1.style.opacity = 0
          bg1.removeAttribute('src')
          // 恢复过渡效果
          setTimeout(() => {
            if (bg1) bg1.style.transition = `opacity ${BACKGROUND_FADE_DURATION}ms ease-in-out, filter 0.3s ease, transform 0.3s ease`
          }, 50)
        }
        if (bg2) {
          bg2.style.transition = 'none'
          bg2.style.opacity = 0
          bg2.removeAttribute('src')
          // 恢复过渡效果
          setTimeout(() => {
            if (bg2) bg2.style.transition = `opacity ${BACKGROUND_FADE_DURATION}ms ease-in-out, filter 0.3s ease, transform 0.3s ease`
          }, 50)
        }
      } else {
        // 使用过渡效果淡出
        if (bg1) {
          bg1.style.opacity = 0
        }
        if (bg2) {
          bg2.style.opacity = 0
        }
        this.backgroundCleanupTimer = setTimeout(() => {
          if (bg1) bg1.removeAttribute('src')
          if (bg2) bg2.removeAttribute('src')
          this.setWallpaperActive(false)
          this.backgroundCleanupTimer = null
        }, BACKGROUND_FADE_DURATION)
      }
    },

    /**
     * 平滑主题切换（用于响应主题模式变化）
     * @param {string} configKey - 用户配置中的背景图配置键名
     * @param {string} containerSelector - 容器选择器
     * @param {boolean} useDefaultBackground - 是否使用默认背景图
     * @param {boolean} autoCreateElements - 是否自动创建背景元素
     */
    smoothThemeTransition(configKey, containerSelector = '.login', useDefaultBackground = false, autoCreateElements = false) {
      const backgroundConfig = this.userConfig?.[configKey]
      
      // 如果不是默认背景配置，则直接重新初始化（自定义背景不受主题影响）
      if (!useDefaultBackground || backgroundConfig !== undefined) {
        this.reinitializeBackground(configKey, containerSelector, useDefaultBackground, autoCreateElements)
        return
      }

      // 对于默认背景，执行平滑过渡
      const bg1 = document.getElementById('bg1')
      const bg2 = document.getElementById('bg2')
      
      if (!bg1 || !bg2) {
        // 如果背景元素不存在，直接重新初始化
        this.reinitializeBackground(configKey, containerSelector, useDefaultBackground, autoCreateElements)
        return
      }

      // 确定当前显示的背景和下一个背景
      const currentBg = bg1.style.opacity != 0 ? bg1 : bg2
      const nextBg = bg1.style.opacity != 0 ? bg2 : bg1

      // 获取新主题对应的背景图
      const isDark = this.useDarkMode
      const localThemeImage = isDark
        ? require('@/assets/background.jpg')
        : require('@/assets/background-light.jpg')
      const newThemeImage = resolveAssetUrl(localThemeImage)

      // 预加载新背景图（CDN 失败时自动回退同源背景）
      const loadGeneration = this.backgroundLoadGeneration
      const applyThemeImage = (src, allowFallback) => {
        const preloadImg = new Image()
        preloadImg.onload = () => {
          if (!this.isBackgroundLoadCurrent(loadGeneration)) return

          // 设置下一个背景的图片源
          nextBg.onload = () => {
            nextBg.onload = null
            if (!this.isBackgroundLoadCurrent(loadGeneration)) return

            // 淡出当前背景
            currentBg.style.opacity = 0
            
            // 稍微延迟后淡入新背景，确保过渡效果平滑
            setTimeout(() => {
              if (!this.isBackgroundLoadCurrent(loadGeneration)) return
              nextBg.style.opacity = this.bkOpacity
            }, 50) // 50ms 延迟，让淡出效果先开始
          }
          nextBg.onerror = retryAssetImage
          nextBg.src = src
        }
        
        preloadImg.onerror = () => {
          if (!this.isBackgroundLoadCurrent(loadGeneration)) return
          if (allowFallback && src !== localThemeImage) {
            applyThemeImage(localThemeImage, false)
            return
          }
          console.warn('主题背景图加载失败，继续显示当前壁纸')
        }
        
        preloadImg.src = src
      }

      applyThemeImage(newThemeImage, true)
    },

    /**
     * 重新初始化背景图（用于响应配置变化）
     */
    reinitializeBackground(configKey, containerSelector = '.login', useDefaultBackground = false, autoCreateElements = false) {
      this.clearBackgroundInterval()
      this.clearBackgroundImages(true) // 使用立即清除
      this.bingWallPaperIndex = 0
      this.customWallPaperIndex = 0
      
      // 延迟一小段时间确保清理完成
      setTimeout(() => {
        this.initializeBackground(configKey, containerSelector, useDefaultBackground, autoCreateElements)
      }, 100)
    }
  }
}
