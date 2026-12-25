<template>
    <div class="page-footer footer" data-entry="up" v-if="!disableFooter">
        <p>© 2024-{{ thisYear }} Designed by <a class="footer-name" href="https://github.com/MarSeventh" target="_blank">SanyueQi</a> for You!
            <a :href="footerLink" target="_blank">
                <font-awesome-icon icon="paper-plane" class="footer-link-icon"/>
            </a>
        </p>
    </div>
</template>

<script>
import { mapGetters } from 'vuex'

export default {
    name: 'Footer',
    computed: {
        ...mapGetters(['userConfig']),
        footerLink() {
            return this.userConfig?.footerLink || 'https://github.com/MarSeventh'
        },
        thisYear() {
            return new Date().getFullYear()
        },
        disableFooter() {
            return this.userConfig?.disableFooter || false
        }
    }
}
</script>

<style scoped>
.page-footer {
    grid-area: 3 / 1;
    align-self: end;
    display: flex;
    justify-content: center;
    align-items: center;
    box-sizing: border-box;
    width: 100%;
    padding: 14px 12px;
    font-size: 14px;
    line-height: 20px;
    color: var(--page-footer-text-color);
    user-select: none;
}
/* 让深色主题的页脚在明亮壁纸上也清晰可读。 */
html.dark body.wallpaper-active .page-footer {
    --page-footer-text-color: #d4d4d8;
    --page-footer-name-color: #f4f4f5;
    text-shadow: 0 1px 4px rgb(0 0 0 / 75%);
}

.page-footer p {
    margin: 0;
}
@media (max-width: 768px) {
    .page-footer {
        font-size: 12px;
    }
}
.footer-name {
    color: var(--page-footer-name-color);
    font-weight: bold;
    text-decoration: none;
    position: relative;
    transition: all 0.3s ease;
}

.footer-name::after {
    content: '';
    position: absolute;
    width: 0;
    height: 2px;
    bottom: -2px;
    left: 0;
    background-color: var(--page-footer-name-color);
    transition: width 0.3s ease-in-out;
}

.footer-name:hover::after {
    width: 100%;
}

.footer-link-icon {
    color: var(--page-footer-name-color);
    margin-left: 5px;
    transition: transform 0.3s ease-in-out;
}

.footer-link-icon:hover {
    transform: scale(1.2) rotate(-12deg);
}
</style>
