<i18n src="@/i18n/common.json"></i18n>
<i18n>
{
  "zh": {
    "fetching_video_log_prompt": "正在获取视频信息变更历史数据...",
    "video_log_empty": "该视频暂无信息变更记录",
    "video_log_fetch_failed": "获取视频信息变更历史数据失败",
    "retry": "重试",
    "pagi_total": "共 {total} 条记录",
    "change": "变化",
    "tracked": "追踪状态",
    "tracked_stop": "停止追踪",
    "tracked_restore": "恢复追踪",
    "tracked_yes": "追踪中",
    "tracked_no": "未追踪"
  },
  "en": {
    "fetching_video_log_prompt": "Now fetching info history of this video...",
    "video_log_empty": "No info history for this video.",
    "video_log_fetch_failed": "Failed to fetch info history of this video",
    "retry": "Retry",
    "pagi_total": "{total} records in total",
    "change": "Change",
    "tracked": "Tracking",
    "tracked_stop": "Tracking stopped",
    "tracked_restore": "Tracking restored",
    "tracked_yes": "Tracked",
    "tracked_no": "Not tracked"
  }
}
</i18n>

<template>
  <div>
    <a-spin v-if="isLoading && !loaded" :spinning="true">
      <label>{{ $t('fetching_video_log_prompt') }}</label>
    </a-spin>
    <template v-else>
      <a-alert v-if="loadFailed" type="error" banner style="margin-bottom: 12px">
        <template slot="message">
          {{ $t('video_log_fetch_failed') }}
          <a style="margin-left: 8px" @click="fetchPage(requestedPage)">{{ $t('retry') }}</a>
        </template>
      </a-alert>
      <a-alert v-else-if="loaded && totalCount === 0" :message="$t('video_log_empty')" banner />
      <a-table
        v-if="loaded && totalCount > 0"
        :columns="columns"
        :rowKey="videoLog => videoLog.id"
        :dataSource="videoLogs"
        :pagination="pagination"
        :loading="isLoading"
        :scroll="{ x: 700 }"
        size="small"
        @change="tableChangeHandler"
      >
        <template slot="added" slot-scope="added">
          {{ $util.tsToDateString(added) }}
        </template>
        <template slot="change" slot-scope="item">
          <a-tag v-if="trackedChange(item)" :color="trackedChange(item).color">{{ trackedChange(item).text }}</a-tag>
          <template v-else>{{ item.attr }}</template>
        </template>
        <template slot="oldval" slot-scope="item">
          <span class="log-value">{{ displayValue(item, item.oldval) }}</span>
        </template>
        <template slot="newval" slot-scope="item">
          <span class="log-value">{{ displayValue(item, item.newval) }}</span>
        </template>
      </a-table>
    </template>
  </div>
</template>

<script>
// The API returns the log newest first and caps the page size at 20,
// so the table pages on the server: each table page is one API request.
const PAGE_SIZE = 20;

export default {
  name: 'VideoDetailLogTable',
  props: {
    aid: {
      type: Number,
      required: true
    }
  },
  data: function () {
    return {
      videoLogs: [],
      totalCount: 0,
      currentPage: 1,
      // the page last asked for; retry uses it when that request fails
      requestedPage: 1,
      loaded: false,
      isLoading: false,
      loadFailed: false,
      requestId: 0,
    }
  },
  computed: {
    // computed rather than built in data() so headers follow a locale switch
    columns: function () {
      return [
        {
          title: this.$t('time'),
          width: '18%',
          dataIndex: 'added',
          scopedSlots: { customRender: 'added' },
        }, {
          title: this.$t('change'),
          width: '16%',
          scopedSlots: { customRender: 'change' },
        }, {
          title: this.$t('oldval'),
          width: '33%',
          scopedSlots: { customRender: 'oldval' },
        }, {
          title: this.$t('newval'),
          width: '33%',
          scopedSlots: { customRender: 'newval' },
        }
      ];
    },
    pagination: function () {
      return {
        size: 'middle',
        current: this.currentPage,
        pageSize: PAGE_SIZE,
        total: this.totalCount,
        showTotal: total => this.$t('pagi_total', { total }),
      };
    },
  },
  watch: {
    aid: function () {
      this.reset();
      this.fetchPage(1);
    }
  },
  methods: {
    trackedChange: function (item) {
      if (item.attr !== 'tracked') {
        return null;
      }
      if (String(item.oldval) === '1' && String(item.newval) === '0') {
        return { text: this.$t('tracked_stop'), color: 'red' };
      }
      if (String(item.oldval) === '0' && String(item.newval) === '1') {
        return { text: this.$t('tracked_restore'), color: 'green' };
      }
      return { text: this.$t('tracked'), color: 'blue' };
    },
    displayValue: function (item, value) {
      if (value === null || value === undefined) {
        return '-';
      }
      if (item.attr === 'tracked') {
        if (String(value) === '1') {
          return this.$t('tracked_yes');
        }
        if (String(value) === '0') {
          return this.$t('tracked_no');
        }
      }
      return value;
    },
    reset: function () {
      this.videoLogs = [];
      this.totalCount = 0;
      this.currentPage = 1;
      this.requestedPage = 1;
      this.loaded = false;
      this.loadFailed = false;
    },
    tableChangeHandler: function (pagination) {
      this.fetchPage(pagination.current);
    },
    fetchPage: function (pn) {
      const requestId = ++this.requestId;
      const aid = this.aid;
      this.requestedPage = pn;
      this.isLoading = true;
      this.loadFailed = false;

      const that = this;
      this.$http.get('video/log', { params: { aid, pn, ps: PAGE_SIZE } })
        .then(function (response) {
          if (requestId !== that.requestId) {
            return;
          }
          that.videoLogs = Array.isArray(response.data) ? response.data : [];
          const totalCount = parseInt(response.headers['x-total-count']);
          that.totalCount = isNaN(totalCount) ? that.videoLogs.length : totalCount;
          that.currentPage = pn;
          that.loaded = true;
        })
        .catch(function (error) {
          console.log(error);
          if (requestId === that.requestId) {
            that.loadFailed = true;
          }
        })
        .finally(function () {
          if (requestId === that.requestId) {
            that.isLoading = false;
          }
        });
    }
  },
  created: function () {
    this.fetchPage(1);
  }
}
</script>

<style scoped>
.log-value {
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
