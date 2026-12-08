<template>
  <FtSettingsSection
    :title="t('Settings.Plugin Settings.Plugin Settings')"
  >
    <p class="plugin-warning">
      {{ t('Settings.Plugin Settings.Warning') }}
    </p>
    <FtFlexBox class="plugin-actions">
      <FtButton
        :label="t('Settings.Plugin Settings.Open Plugins Folder')"
        :icon="['fas', 'folder-open']"
        @click="openPluginsFolder"
      />
      <FtButton
        :label="t('Settings.Plugin Settings.Refresh')"
        :icon="['fas', 'sync']"
        @click="refreshPlugins"
      />
    </FtFlexBox>
    <div class="plugin-list">
      <p
        v-if="!loading && plugins.length === 0"
        class="plugin-empty"
      >
        {{ t('Settings.Plugin Settings.No Plugins Found') }}
      </p>
      <div
        v-for="plugin in plugins"
        :key="plugin.id"
        class="plugin-card"
        :data-plugin-id="plugin.id"
      >
        <div class="plugin-card-header">
          <div class="plugin-meta">
            <div class="plugin-name-row">
              <p class="plugin-name">
                {{ plugin.name }}
              </p>
              <span
                v-if="plugin.role === 'dependency'"
                class="plugin-tag"
              >
                {{ t('Settings.Plugin Settings.Dependency') }}
              </span>
            </div>
            <p class="plugin-sub">
              <template v-if="plugin.author && plugin.version">
                {{ plugin.author }} - {{ plugin.version }}
              </template>
              <template v-else-if="plugin.author">
                {{ plugin.author }}
              </template>
              <template v-else-if="plugin.version">
                {{ plugin.version }}
              </template>
            </p>
            <p
              v-if="plugin.description"
              class="plugin-description"
            >
              {{ plugin.description }}
            </p>
            <p
              v-if="plugin.error || runtimeErrors[plugin.id]"
              class="plugin-error"
            >
              {{ plugin.error || runtimeErrors[plugin.id] }}
            </p>
            <p
              v-if="dependencyWarning(plugin)"
              class="plugin-error"
            >
              {{ dependencyWarning(plugin) }}
            </p>
            <p
              v-if="usedByLabel(plugin)"
              class="plugin-used-by"
            >
              {{ usedByLabel(plugin) }}
            </p>
          </div>
          <div class="plugin-controls">
            <FtIconButton
              v-if="hasSettings(plugin)"
              class="plugin-config-button"
              :icon="['fas', 'sliders-h']"
              :title="t('Settings.Plugin Settings.Configure')"
              theme="secondary"
              :padding="8"
              :size="16"
              :use-shadow="false"
              @click="toggleSettings(plugin)"
            />
            <FtToggleSwitch
              :label="isEnabled(plugin.id)
                ? t('Settings.Plugin Settings.Enabled')
                : t('Settings.Plugin Settings.Disabled')"
              compact
              :default-value="isEnabled(plugin.id)"
              :disabled="Boolean(plugin.error)"
              @change="(enabled) => handleToggle(plugin, enabled)"
            />
          </div>
        </div>
        <div
          v-if="openSettingsId === plugin.id && settingsReady"
          class="plugin-config"
        >
          <div
            class="plugin-config-extra"
            :data-plugin-settings="plugin.id"
          />
          <div
            v-for="setting in plugin.settings"
            :key="setting.id"
            class="plugin-config-field"
          >
            <FtSelect
              v-if="setting.type === 'select'"
              :placeholder="setting.label"
              :value="String(settingValues[setting.id] ?? setting.default)"
              :select-names="settingOptionNames(setting)"
              :select-values="settingOptionValues(setting)"
              :tooltip="setting.description"
              :icon="['fas', 'language']"
              @change="(value) => handleSettingChange(plugin, setting, value)"
            />
            <div
              v-else-if="setting.type === 'ranked'"
              class="plugin-ranked"
            >
              <p class="plugin-ranked-label">
                {{ setting.label }}
              </p>
              <p
                v-if="setting.description"
                class="plugin-config-help"
              >
                {{ setting.description }}
              </p>
              <p
                v-if="rankedValues(setting).length === 0"
                class="plugin-ranked-empty"
              >
                {{ t('Settings.Plugin Settings.Nothing selected') }}
              </p>
              <ul
                v-else
                class="plugin-ranked-list"
              >
                <li
                  v-for="(value, index) in rankedValues(setting)"
                  :key="value"
                  class="plugin-ranked-item"
                >
                  <span class="plugin-ranked-priority">{{ index + 1 }}</span>
                  <span class="plugin-ranked-name">{{ rankedOptionLabel(setting, value) }}</span>
                  <div class="plugin-ranked-actions">
                    <FtIconButton
                      :title="t('Settings.Plugin Settings.Move up')"
                      :icon="['fas', 'arrow-up']"
                      theme="secondary"
                      :padding="6"
                      :size="14"
                      :use-shadow="false"
                      :disabled="index === 0"
                      @click="moveRankedValue(plugin, setting, index, -1)"
                    />
                    <FtIconButton
                      :title="t('Settings.Plugin Settings.Move down')"
                      :icon="['fas', 'arrow-down']"
                      theme="secondary"
                      :padding="6"
                      :size="14"
                      :use-shadow="false"
                      :disabled="index === rankedValues(setting).length - 1"
                      @click="moveRankedValue(plugin, setting, index, 1)"
                    />
                    <FtIconButton
                      :title="t('Settings.Plugin Settings.Remove')"
                      :icon="['fas', 'times']"
                      theme="secondary"
                      :padding="6"
                      :size="14"
                      :use-shadow="false"
                      @click="removeRankedValue(plugin, setting, index)"
                    />
                  </div>
                </li>
              </ul>
              <FtSelect
                v-if="rankedAddValues(setting).length > 0"
                :key="`add-${setting.id}-${rankedValues(setting).join(',')}`"
                class="plugin-ranked-add"
                :placeholder="t('Settings.Plugin Settings.Add')"
                value="__add__"
                :select-names="[t('Settings.Plugin Settings.Add'), ...rankedAddNames(setting)]"
                :select-values="['__add__', ...rankedAddValues(setting)]"
                :icon="['fas', 'plus']"
                @change="(value) => addRankedValue(plugin, setting, value)"
              />
            </div>
            <FtToggleSwitch
              v-else-if="setting.type === 'toggle'"
              :label="setting.label"
              compact
              :tooltip="setting.description"
              :default-value="Boolean(settingValues[setting.id] ?? setting.default)"
              @change="(value) => handleSettingChange(plugin, setting, value)"
            />
            <FtInput
              v-else-if="setting.type === 'number'"
              :label="setting.label"
              :placeholder="setting.label"
              :tooltip="setting.description"
              input-type="number"
              :show-action-button="false"
              :show-label="true"
              :value="String(settingValues[setting.id] ?? setting.default)"
              @input="(value) => handleSettingChange(plugin, setting, value)"
            />
            <FtInput
              v-else
              :label="setting.label"
              :placeholder="setting.placeholder || setting.label"
              :tooltip="setting.description"
              :show-action-button="false"
              :show-label="true"
              :value="String(settingValues[setting.id] ?? setting.default ?? '')"
              @input="(value) => handleSettingChange(plugin, setting, value)"
            />
            <span
              v-if="setting.description && setting.type !== 'select' && setting.type !== 'ranked' && setting.type !== 'toggle'"
              class="plugin-config-help"
            >
              {{ setting.description }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </FtSettingsSection>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import FtSettingsSection from '../FtSettingsSection/FtSettingsSection.vue'
import FtFlexBox from '../ft-flex-box/ft-flex-box.vue'
import FtButton from '../FtButton/FtButton.vue'
import FtToggleSwitch from '../FtToggleSwitch/FtToggleSwitch.vue'
import FtIconButton from '../FtIconButton/FtIconButton.vue'
import FtSelect from '../FtSelect/FtSelect.vue'
import FtInput from '../FtInput/FtInput.vue'

import store from '../../store/index'
import { showToast } from '../../helpers/utils'
import { getPluginRuntimeError, isPluginRunning, notifyPluginSettingsPanel, startPlugin, stopPlugin, updatePluginSettings } from '../../helpers/plugins'

const { t } = useI18n()

const plugins = ref([])
const loading = ref(true)
const pluginsDirectory = ref('')
/** @type {import('vue').Ref<Record<string, string>>} */
const runtimeErrors = ref({})
const openSettingsId = ref(null)
const settingsReady = ref(false)
/** @type {import('vue').Ref<Record<string, unknown>>} */
const settingValues = ref({})

/** @type {import('vue').ComputedRef<Set<string>>} */
const enabledIds = computed(() => {
  try {
    const parsed = JSON.parse(store.getters.getEnabledPlugins || '[]')
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
})

/**
 * @param {string} pluginId
 * @returns {boolean}
 */
function isEnabled(pluginId) {
  return enabledIds.value.has(pluginId)
}

/**
 * @param {object} plugin
 * @returns {boolean}
 */
function hasSettings(plugin) {
  return Array.isArray(plugin.settings) && plugin.settings.length > 0
}

/**
 * @param {string} pluginId
 * @returns {object | undefined}
 */
function pluginById(pluginId) {
  return plugins.value.find((plugin) => plugin.id === pluginId)
}

/**
 * @param {object} plugin
 * @returns {string}
 */
function dependencyWarning(plugin) {
  const missing = []
  const disabled = []

  for (const depId of plugin.depends || []) {
    const dep = pluginById(depId)
    if (!dep) {
      missing.push(depId)
    } else if (!isEnabled(depId)) {
      disabled.push(dep.name || depId)
    }
  }

  if (missing.length > 0) {
    return t('Settings.Plugin Settings.Missing dependency', { plugin: missing.join(', ') })
  }

  if (disabled.length > 0) {
    return t('Settings.Plugin Settings.Disabled dependency', { plugin: disabled.join(', ') })
  }

  return ''
}

/**
 * @param {object} plugin
 * @returns {string}
 */
function usedByLabel(plugin) {
  const names = plugins.value
    .filter((item) => isEnabled(item.id) && Array.isArray(item.depends) && item.depends.includes(plugin.id))
    .map((item) => item.name)

  if (names.length === 0) {
    return ''
  }

  return t('Settings.Plugin Settings.Used by', { plugins: names.join(', ') })
}

/**
 * @param {object} setting
 * @returns {string[]}
 */
function settingOptionNames(setting) {
  return Array.isArray(setting.options) ? setting.options.map((option) => option.label) : []
}

/**
 * @param {object} setting
 * @returns {string[]}
 */
function settingOptionValues(setting) {
  return Array.isArray(setting.options) ? setting.options.map((option) => option.value) : []
}

/**
 * @param {object} setting
 * @param {unknown} rawValue
 * @returns {string[]}
 */
function normalizeRankedValue(setting, rawValue) {
  const allowed = new Set(settingOptionValues(setting))
  const list = Array.isArray(rawValue)
    ? rawValue
    : (typeof rawValue === 'string' && rawValue.length > 0 ? [rawValue] : [])
  const unique = []
  const seen = new Set()

  for (const value of list) {
    if (typeof value !== 'string' || !allowed.has(value) || seen.has(value)) {
      continue
    }
    seen.add(value)
    unique.push(value)
  }

  return unique
}

/**
 * @param {object} setting
 * @returns {string[]}
 */
function rankedValues(setting) {
  return normalizeRankedValue(setting, settingValues.value[setting.id] ?? setting.default)
}

/**
 * @param {object} setting
 * @param {string} value
 * @returns {string}
 */
function rankedOptionLabel(setting, value) {
  const option = Array.isArray(setting.options)
    ? setting.options.find((item) => item.value === value)
    : null
  return option?.label || value
}

/**
 * @param {object} setting
 * @returns {{ value: string, label: string }[]}
 */
function rankedAddOptions(setting) {
  const selected = new Set(rankedValues(setting))
  return Array.isArray(setting.options)
    ? setting.options.filter((option) => !selected.has(option.value))
    : []
}

/**
 * @param {object} setting
 * @returns {string[]}
 */
function rankedAddNames(setting) {
  return rankedAddOptions(setting).map((option) => option.label)
}

/**
 * @param {object} setting
 * @returns {string[]}
 */
function rankedAddValues(setting) {
  return rankedAddOptions(setting).map((option) => option.value)
}

/**
 * @param {object} plugin
 * @param {object} setting
 * @param {string} value
 */
async function addRankedValue(plugin, setting, value) {
  if (!value || value === '__add__') {
    return
  }

  const current = rankedValues(setting)
  if (current.includes(value)) {
    return
  }

  await handleSettingChange(plugin, setting, [...current, value])
}

/**
 * @param {object} plugin
 * @param {object} setting
 * @param {number} index
 */
async function removeRankedValue(plugin, setting, index) {
  const current = [...rankedValues(setting)]
  current.splice(index, 1)
  await handleSettingChange(plugin, setting, current)
}

/**
 * @param {object} plugin
 * @param {object} setting
 * @param {number} index
 * @param {number} delta
 */
async function moveRankedValue(plugin, setting, index, delta) {
  const current = [...rankedValues(setting)]
  const nextIndex = index + delta
  if (nextIndex < 0 || nextIndex >= current.length) {
    return
  }

  const [item] = current.splice(index, 1)
  current.splice(nextIndex, 0, item)
  await handleSettingChange(plugin, setting, current)
}

function refreshRuntimeErrors() {
  /** @type {Record<string, string>} */
  const errors = {}

  for (const plugin of plugins.value) {
    const error = getPluginRuntimeError(plugin.id)
    if (error) {
      errors[plugin.id] = error
    }
  }

  runtimeErrors.value = errors
}

async function refreshPlugins() {
  if (!process.env.IS_ELECTRON) {
    loading.value = false
    return
  }

  loading.value = true

  try {
    plugins.value = await window.ftElectron.getPlugins()
    pluginsDirectory.value = await window.ftElectron.getPluginsDirectory()
  } catch (error) {
    console.error(error)
    plugins.value = []
  } finally {
    loading.value = false
    refreshRuntimeErrors()
  }
}

async function openPluginsFolder() {
  if (!process.env.IS_ELECTRON) {
    return
  }

  try {
    const result = await window.ftElectron.openPluginsFolder()
    if (result?.path) {
      pluginsDirectory.value = result.path
    }

    if (!result?.ok) {
      showToast(t('Settings.Plugin Settings.Could not open plugins folder', {
        path: result?.path || pluginsDirectory.value
      }))
    }
  } catch (error) {
    console.error(error)
    showToast(t('Settings.Plugin Settings.Could not open plugins folder', {
      path: pluginsDirectory.value
    }))
  }
}

/**
 * @param {object} plugin
 */
async function toggleSettings(plugin) {
  if (openSettingsId.value === plugin.id) {
    closeSettingsPanel()
    return
  }

  closeSettingsPanel()
  settingsReady.value = false
  openSettingsId.value = plugin.id

  /** @type {Record<string, unknown>} */
  const values = {}
  let stored = {}

  try {
    stored = await window.ftElectron.getPluginStorage(plugin.id)
  } catch (error) {
    console.error(error)
  }

  for (const setting of plugin.settings) {
    const raw = stored?.[setting.id] ?? setting.default
    values[setting.id] = setting.type === 'ranked'
      ? normalizeRankedValue(setting, raw)
      : raw
  }

  settingValues.value = values
  settingsReady.value = true
  await nextTick()
  notifyPluginSettingsPanel(
    plugin.id,
    true,
    document.querySelector(`[data-plugin-settings="${plugin.id}"]`)
  )
}

function closeSettingsPanel() {
  if (openSettingsId.value) {
    notifyPluginSettingsPanel(openSettingsId.value, false)
  }

  openSettingsId.value = null
  settingsReady.value = false
}

/**
 * @param {object} plugin
 * @param {object} setting
 * @param {unknown} rawValue
 */
async function handleSettingChange(plugin, setting, rawValue) {
  const value = normalizeSettingValue(setting, rawValue)
  settingValues.value = {
    ...settingValues.value,
    [setting.id]: value
  }

  try {
    await updatePluginSettings(plugin.id, { [setting.id]: value })
  } catch (error) {
    console.error(error)
    showToast(t('Settings.Plugin Settings.Could not save plugin settings'))
  }
}

/**
 * @param {object} setting
 * @param {unknown} rawValue
 * @returns {unknown}
 */
function normalizeSettingValue(setting, rawValue) {
  if (setting.type === 'toggle') {
    return Boolean(rawValue)
  }

  if (setting.type === 'number') {
    const parsed = Number(rawValue)
    if (!Number.isFinite(parsed)) {
      return setting.default
    }

    let next = parsed
    if (Number.isFinite(setting.min)) {
      next = Math.max(setting.min, next)
    }
    if (Number.isFinite(setting.max)) {
      next = Math.min(setting.max, next)
    }
    return next
  }

  if (setting.type === 'select') {
    const allowed = new Set(settingOptionValues(setting))
    return allowed.has(rawValue) ? rawValue : setting.default
  }

  if (setting.type === 'ranked') {
    return normalizeRankedValue(setting, rawValue)
  }

  return typeof rawValue === 'string' ? rawValue.slice(0, 200) : String(rawValue ?? '')
}

/**
 * @param {object} plugin
 * @param {boolean} enabled
 */
async function handleToggle(plugin, enabled) {
  const nextIds = new Set(enabledIds.value)

  if (enabled) {
    const missing = []

    for (const depId of plugin.depends || []) {
      const dep = pluginById(depId)
      if (!dep || dep.error) {
        missing.push(depId)
        continue
      }

      if (!nextIds.has(depId) || !isPluginRunning(depId)) {
        nextIds.add(depId)
        try {
          await startPlugin(depId)
          if (!isEnabled(depId)) {
            showToast(t('Settings.Plugin Settings.Enabled dependency', { plugin: dep.name }))
          }
        } catch (error) {
          console.error(error)
          showToast(t('Settings.Plugin Settings.Plugin failed to start', { plugin: dep.name }))
        }
      }
    }

    nextIds.add(plugin.id)
    try {
      await startPlugin(plugin.id)
      showToast(t('Settings.Plugin Settings.Plugin enabled', { plugin: plugin.name }))
    } catch (error) {
      console.error(error)
      showToast(t('Settings.Plugin Settings.Plugin failed to start', { plugin: plugin.name }))
    }

    if (missing.length > 0) {
      showToast(t('Settings.Plugin Settings.Missing dependency', { plugin: missing.join(', ') }))
    }
  } else {
    const dependents = usedByNames(plugin)
    nextIds.delete(plugin.id)
    await stopPlugin(plugin.id)
    showToast(t('Settings.Plugin Settings.Plugin disabled', { plugin: plugin.name }))

    if (dependents.length > 0) {
      showToast(t('Settings.Plugin Settings.Used by', { plugins: dependents.join(', ') }))
    }

    if (openSettingsId.value === plugin.id) {
      closeSettingsPanel()
    }
  }

  await store.dispatch('updateEnabledPlugins', JSON.stringify([...nextIds]))
  refreshRuntimeErrors()
}

/**
 * @param {object} plugin
 * @returns {string[]}
 */
function usedByNames(plugin) {
  return plugins.value
    .filter((item) => isEnabled(item.id) && Array.isArray(item.depends) && item.depends.includes(plugin.id))
    .map((item) => item.name)
}

onMounted(() => {
  refreshPlugins()
})
</script>

<style scoped src="./PluginSettings.css" />
