<template>
  <div class="custom-themes">
    <p class="theme-warning">
      {{ t('Settings.Theme Settings.Custom Theme Warning') }}
    </p>
    <FtFlexBox class="theme-actions">
      <FtButton
        :label="t('Settings.Theme Settings.Open Themes Folder')"
        :icon="['fas', 'folder-open']"
        @click="openThemesFolder"
      />
      <FtButton
        :label="t('Settings.Theme Settings.Refresh')"
        :icon="['fas', 'sync']"
        @click="refreshThemes"
      />
    </FtFlexBox>
    <div class="theme-list">
      <p
        v-if="!loading && orderedThemes.length === 0"
        class="theme-empty"
      >
        {{ t('Settings.Theme Settings.No Themes Found') }}
      </p>
      <div
        v-for="theme in orderedThemes"
        :key="theme.id"
        class="theme-card"
        :class="{ enabled: isEnabled(theme.id) }"
      >
        <div class="theme-card-header">
          <div
            v-if="isEnabled(theme.id)"
            class="theme-reorder"
          >
            <FtIconButton
              class="theme-reorder-button"
              :icon="['fas', 'angle-up']"
              :title="t('Settings.Theme Settings.Move Up')"
              theme="secondary"
              :padding="6"
              :size="14"
              :use-shadow="false"
              :disabled="enabledIndex(theme.id) <= 0"
              @click="moveTheme(theme.id, -1)"
            />
            <FtIconButton
              class="theme-reorder-button"
              :icon="['fas', 'angle-down']"
              :title="t('Settings.Theme Settings.Move Down')"
              theme="secondary"
              :padding="6"
              :size="14"
              :use-shadow="false"
              :disabled="enabledIndex(theme.id) === enabledIds.length - 1"
              @click="moveTheme(theme.id, 1)"
            />
          </div>
          <div class="theme-meta">
            <p class="theme-name">
              {{ theme.name }}
            </p>
            <p
              v-if="isEnabled(theme.id)"
              class="theme-priority"
            >
              {{ t('Settings.Theme Settings.Layer', { n: enabledIndex(theme.id) + 1 }) }}
            </p>
            <p class="theme-sub">
              <template v-if="theme.author && theme.version">
                {{ theme.author }} - {{ theme.version }}
              </template>
              <template v-else-if="theme.author">
                {{ theme.author }}
              </template>
              <template v-else-if="theme.version">
                {{ theme.version }}
              </template>
            </p>
            <p
              v-if="theme.description"
              class="theme-description"
            >
              {{ theme.description }}
            </p>
            <p
              v-if="theme.error || runtimeErrors[theme.id]"
              class="theme-error"
            >
              {{ theme.error || runtimeErrors[theme.id] }}
            </p>
          </div>
          <div class="theme-controls">
            <FtToggleSwitch
              :label="isEnabled(theme.id)
                ? t('Settings.Theme Settings.Enabled')
                : t('Settings.Theme Settings.Disabled')"
              compact
              :default-value="isEnabled(theme.id)"
              :disabled="Boolean(theme.error)"
              @change="(enabled) => handleToggle(theme, enabled)"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import FtFlexBox from '../ft-flex-box/ft-flex-box.vue'
import FtButton from '../FtButton/FtButton.vue'
import FtToggleSwitch from '../FtToggleSwitch/FtToggleSwitch.vue'
import FtIconButton from '../FtIconButton/FtIconButton.vue'

import store from '../../store/index'
import { showToast } from '../../helpers/utils'
import { applyCustomThemes, getThemeRuntimeError } from '../../helpers/themes'

const { t } = useI18n()

const themes = ref([])
const loading = ref(true)
const themesDirectory = ref('')
/** @type {import('vue').Ref<Record<string, string>>} */
const runtimeErrors = ref({})

/** @type {import('vue').ComputedRef<string[]>} */
const enabledIds = computed(() => {
  try {
    const parsed = JSON.parse(store.getters.getEnabledCustomThemes || '[]')
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
})

/** @type {import('vue').ComputedRef<object[]>} */
const orderedThemes = computed(() => {
  const byId = new Map(themes.value.map((theme) => [theme.id, theme]))
  const enabled = []

  for (const id of enabledIds.value) {
    const theme = byId.get(id)
    if (theme) {
      enabled.push(theme)
      byId.delete(id)
    }
  }

  const disabled = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
  return [...enabled, ...disabled]
})

/**
 * @param {string} themeId
 * @returns {boolean}
 */
function isEnabled(themeId) {
  return enabledIds.value.includes(themeId)
}

/**
 * @param {string} themeId
 * @returns {number}
 */
function enabledIndex(themeId) {
  return enabledIds.value.indexOf(themeId)
}

function refreshRuntimeErrors() {
  /** @type {Record<string, string>} */
  const errors = {}

  for (const theme of themes.value) {
    const error = getThemeRuntimeError(theme.id)
    if (error) {
      errors[theme.id] = error
    }
  }

  runtimeErrors.value = errors
}

async function refreshThemes() {
  if (!process.env.IS_ELECTRON) {
    loading.value = false
    return
  }

  loading.value = true

  try {
    themes.value = await window.ftElectron.getThemes()
    themesDirectory.value = await window.ftElectron.getThemesDirectory()
  } catch (error) {
    console.error(error)
    themes.value = []
  }

  try {
    await applyCustomThemes()
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
    refreshRuntimeErrors()
  }
}

async function openThemesFolder() {
  if (!process.env.IS_ELECTRON) {
    return
  }

  try {
    const result = await window.ftElectron.openThemesFolder()
    if (result?.path) {
      themesDirectory.value = result.path
    }

    if (!result?.ok) {
      showToast(t('Settings.Theme Settings.Could not open themes folder', {
        path: result?.path || themesDirectory.value
      }))
    }
  } catch (error) {
    console.error(error)
    showToast(t('Settings.Theme Settings.Could not open themes folder', {
      path: themesDirectory.value
    }))
  }
}

/**
 * @param {string[]} ids
 */
async function saveEnabledIds(ids) {
  await store.dispatch('updateEnabledCustomThemes', JSON.stringify(ids))
  refreshRuntimeErrors()
}

/**
 * @param {object} theme
 * @param {boolean} enabled
 */
async function handleToggle(theme, enabled) {
  const nextIds = enabledIds.value.filter((id) => id !== theme.id)

  if (enabled) {
    nextIds.push(theme.id)
    showToast(t('Settings.Theme Settings.Theme enabled', { theme: theme.name }))
  } else {
    showToast(t('Settings.Theme Settings.Theme disabled', { theme: theme.name }))
  }

  await saveEnabledIds(nextIds)
}

/**
 * @param {string} themeId
 * @param {number} direction
 */
async function moveTheme(themeId, direction) {
  const ids = [...enabledIds.value]
  const index = ids.indexOf(themeId)
  const next = index + direction

  if (index < 0 || next < 0 || next >= ids.length) {
    return
  }

  const swapped = ids[next]
  ids[next] = ids[index]
  ids[index] = swapped

  await saveEnabledIds(ids)
}

onMounted(() => {
  refreshThemes()
})
</script>

<style scoped src="./CustomThemeSettings.css" />
