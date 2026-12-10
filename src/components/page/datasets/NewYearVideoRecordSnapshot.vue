<i18n src="@/i18n/common.json"></i18n>
<i18n src="@/i18n/newYearVideoRecordSnapshot.json"></i18n>

<template>
  <div class="snapshot" v-wechat-title="$t('snapshot') + ' - ' + $t('tdd')">
    <div class="tdd-breadcrumb">
      <a-breadcrumb>
        <a-breadcrumb-item><router-link to="/">{{ $t('page_name.home') }}</router-link></a-breadcrumb-item>
        <a-breadcrumb-item>{{ $t('page_name.datasets') }}</a-breadcrumb-item>
        <a-breadcrumb-item>{{ $t('snapshot') }}</a-breadcrumb-item>
      </a-breadcrumb>
    </div>

    <section class="section-block">
      <h1>{{ $t('snapshot') }}</h1>
      <a-spin v-if="loading" />
      <a-alert v-else-if="!manifest" type="error" show-icon>
        <span slot="message">
          {{ $t('loadError') }}
          <a-button type="link" size="small" @click="loadManifest">{{ $t('tryAgain') }}</a-button>
        </span>
      </a-alert>
      <template v-else>
        <p>{{ english ? $t('intro') : manifest.description }}</p>
        <table class="downloads" :aria-label="$t('snapshot')">
          <thead>
            <tr>
              <th scope="col">{{ $t('year') }}</th>
              <th v-for="kind in kinds" :key="kind" scope="col">{{ $t(kind) }}</th>
              <th scope="col" class="notes">{{ $t('notes') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in manifest.years" :key="row.year">
              <th scope="row">{{ row.year }}</th>
              <td v-for="kind in kinds" :key="kind">
                <div class="file">
                  <span>{{ $tc('videos', row[kind].videos, { count: row[kind].videos.toLocaleString('en-US') }) }}</span>
                  <div class="file-actions">
                    <a :href="base + row[kind].path" :download="fileName(row[kind].path)"
                       :aria-label="$t('download', { year: row.year, kind: $t(kind), size: size(row[kind].bytes) })">
                      <a-icon type="download" /> {{ size(row[kind].bytes) }}
                    </a>
                    <a-popover v-if="validHash(row[kind].sha256)" trigger="click" placement="top">
                      <div slot="content" class="checksum">
                        <div class="checksum-heading">
                          <strong>SHA-256</strong>
                          <a-button type="link" size="small" icon="copy"
                                    :aria-label="$t('copyFileHash', { file: fileName(row[kind].path) })"
                                    @click="copyHash(row[kind].sha256)">
                            {{ $t('copyHash') }}
                          </a-button>
                        </div>
                        <span>{{ fileName(row[kind].path) }}</span>
                        <code>{{ row[kind].sha256 }}</code>
                      </div>
                      <button type="button" class="hash-trigger" :title="$t('hashTitle')"
                              :aria-label="$t('showFileHash', { year: row.year, kind: $t(kind) })">
                        <a-icon type="safety" aria-hidden="true" />
                      </button>
                    </a-popover>
                  </div>
                </div>
              </td>
              <td class="notes">{{ note(row) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="format">
          {{ $t('format') }}
          <i18n path="hashHint" tag="span"><a-icon type="safety" :aria-label="$t('hashTitle')" /></i18n>
        </p>
      </template>
    </section>

    <div class="section-separator"></div>
    <section class="section-block">
      <div class="heading">
        <h1>{{ $t('usage') }}</h1>
        <a-button v-if="manifest" :href="base + manifest.guide" :download="fileName(manifest.guide)" icon="download">
          {{ $t('guide') }}
        </a-button>
      </div>
      <a-alert class="row-limit" type="warning" show-icon
               :message="$t('excelLimit')" :description="rowWarning" />
      <a-collapse :default-active-key="['scope']">
        <a-collapse-panel key="scope" :header="$t('scope')">
          <p><strong>{{ $t('selection') }}</strong> {{ $t('filter') }}</p>
          <p v-for="key in ['coverage', 'first', 'exceptions', 'nearest', 'unavailable']" :key="key">{{ $t(key) }}</p>
        </a-collapse-panel>
        <a-collapse-panel key="fields" :header="$t('fields')">
          <p v-for="field in fields" :key="field.name">
            <code>{{ field.name }}</code> {{ $t(field.text) }}
          </p>
        </a-collapse-panel>
        <a-collapse-panel key="example" :header="$t('example')">
          <p>{{ $t('howTo') }}</p>
          <dl class="example">
            <dt>2025-01-01 05:07:41</dt><dd>{{ $t('plays', { count: '142,928' }) }}</dd>
            <dt>2026-01-01 04:05:43</dt><dd>{{ $t('plays', { count: '149,453' }) }}</dd>
            <dt>{{ $t('increase') }}</dt><dd><strong>{{ $t('plays', { count: '6,525' }) }}</strong></dd>
          </dl>
          <p>{{ $t('missing') }}</p>
        </a-collapse-panel>
      </a-collapse>
    </section>
  </div>
</template>

<script>
const dataset = 'new-year-video-record-snapshot';
const base = `/downloads/${dataset}/`;
const prefix = `public/tdd_${dataset}_`;
const kinds = ['main', 'supplement'];
const fields = [
  { name: 'added', text: 'added' },
  { name: 'aid', text: 'aid' },
  { name: 'bvid', text: 'bvid' },
  { name: 'view, danmaku, reply, favorite, coin, share, like', text: 'stats' },
  { name: 'status', text: 'status' },
  { name: 'offset_seconds', text: 'offset' },
];

// Only link to the two published files for each year, never an arbitrary URL.
function validRow(row) {
  return row && Number.isInteger(row.year) && row.year >= 2020 && row.year <= 9999 &&
    typeof row.note === 'string' && kinds.every(kind => {
      const file = row[kind];
      return file && file.path === `${prefix}${row.year}-${kind}.zip` &&
        Number.isSafeInteger(file.videos) && file.videos >= 0 &&
        Number.isSafeInteger(file.bytes) && file.bytes > 0;
    });
}

export default {
  name: 'NewYearVideoRecordSnapshot',
  data() {
    return { base, kinds, fields, manifest: null, loading: false };
  },
  computed: {
    english() {
      return this.$i18n.locale === 'en';
    },
    rowWarning() {
      const advice = this.$t('checkRows');
      if (!this.manifest) return advice;
      const largest = this.manifest.years.reduce((a, b) => a.main.videos >= b.main.videos ? a : b);
      const count = (largest.main.videos + 1).toLocaleString('en-US');
      return this.$t('largestMain', { year: largest.year, count }) + ' ' + advice;
    },
  },
  created() {
    this.loadManifest();
  },
  methods: {
    validHash(hash) {
      return typeof hash === 'string' && /^[a-f0-9]{64}$/i.test(hash);
    },
    async copyHash(hash) {
      try {
        await navigator.clipboard.writeText(hash);
        this.$message.success(this.$t('hashCopied'));
      } catch {
        this.$message.warning(this.$t('copyManually'));
      }
    },
    fileName(path) {
      return path.slice(path.lastIndexOf('/') + 1);
    },
    async loadManifest() {
      this.loading = true;
      try {
        const response = await fetch(base + 'downloads.json', { cache: 'no-cache' });
        if (!response.ok) throw new Error('Download list unavailable');
        const data = await response.json();
        if (data.guide !== `${prefix}README.txt` || typeof data.description !== 'string' ||
            !Array.isArray(data.years) || !data.years.length || !data.years.every(validRow) ||
            new Set(data.years.map(row => row.year)).size !== data.years.length) {
          throw new Error('Invalid download list');
        }
        data.years.sort((a, b) => b.year - a.year);
        this.manifest = data;
      } catch {
        this.manifest = null;
      } finally {
        this.loading = false;
      }
    },
    note(row) {
      const key = 'yearNotes.' + row.year;
      return this.english && this.$te(key) ? this.$t(key) : row.note;
    },
    size(bytes) {
      if (bytes < 1000) return bytes + ' B';
      if (bytes < 1000000) return Math.round(bytes / 10) / 100 + ' KB';
      return (bytes / 1000000).toFixed(2) + ' MB';
    },
  },
};
</script>

<style scoped>
.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  margin-bottom: 14px;
  gap: 8px;
}
.heading h1 {
  margin: 0;
}
.row-limit {
  margin-bottom: 16px;
}
.checksum {
  width: 340px;
  max-width: calc(100vw - 64px);
  overflow-wrap: anywhere;
}
.checksum-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}
.checksum > span {
  color: rgba(0, 0, 0, 0.55);
  font-size: 13px;
}
.checksum code {
  display: block;
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 4px;
  background: #f5f5f5;
  font-size: 13px;
  line-height: 1.6;
  user-select: all;
}
.downloads {
  width: 100%;
  font-variant-numeric: tabular-nums;
}
.downloads th,
.downloads td {
  padding: 14px 16px;
  text-align: left;
  border-bottom: 1px solid #e8e8e8;
}
.downloads th {
  font-weight: 500;
  color: rgba(0, 0, 0, 0.85);
}
.downloads thead {
  background: #fafafa;
}
.downloads tbody tr:hover {
  background: #e6f7ff;
}
.file {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  white-space: nowrap;
}
.file-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}
.file-actions a {
  min-width: 86px;
}
.hash-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: rgba(0, 0, 0, 0.45);
  font-size: 16px;
  cursor: pointer;
}
.hash-trigger:hover, .hash-trigger:focus-visible, .hash-trigger.ant-popover-open {
  color: #1890ff;
  background: #e6f7ff;
}
.notes {
  width: 46%;
}
.snapshot .format {
  margin: 12px 0 0;
  color: rgba(0, 0, 0, 0.55);
}
.example {
  display: grid;
  grid-template-columns: max-content max-content;
  gap: 4px 24px;
  font-variant-numeric: tabular-nums;
}
.example dd {
  text-align: right;
  margin: 0;
}
@media (max-width: 1050px) {
  .file {
    align-items: stretch;
    flex-direction: column;
    gap: 2px;
  }
  .downloads th, .downloads td {
    padding: 10px 12px;
  }
}
@media (max-width: 760px) {
  .downloads, .downloads thead, .downloads tbody {
    display: block;
  }
  .downloads tr {
    display: grid;
    grid-template-columns: 18% 42% 40%;
    align-items: baseline;
    border-bottom: 1px solid #e8e8e8;
  }
  .downloads th, .downloads td {
    border: 0;
    padding: 8px 4px;
  }
  .downloads thead .notes {
    display: none;
  }
  .downloads td.notes {
    grid-column: 1 / -1;
    width: 100%;
    font-size: 13px;
    padding-top: 0;
    color: rgba(0, 0, 0, 0.55);
  }
  .file a {
    padding: 4px 0;
  }
  .file {
    white-space: normal;
  }
  .snapshot .format {
    margin-top: 8px;
  }
}
@media (max-width: 360px) {
  .file-actions a {
    min-width: 0;
  }
  .file {
    font-size: 12px;
  }
  .example {
    gap: 4px 10px;
    font-size: 13px;
  }
}
</style>
