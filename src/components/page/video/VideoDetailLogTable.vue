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
    <a-spin v-if="isLoading" :spinning="true">
      <label>{{ $t('fetching_video_log_prompt') }}</label>
    </a-spin>
    <a-alert v-else-if="loadFailed" type="error" banner>
      <template slot="message">
        {{ $t('video_log_fetch_failed') }}
        <a style="margin-left: 8px" @click="fetchVideoLogs(aid)">{{ $t('retry') }}</a>
      </template>
    </a-alert>
    <a-alert v-else-if="videoLogs.length === 0" :message="$t('video_log_empty')" banner />
    <a-table
      v-else
      :columns="columns"
      :rowKey="videoLog => videoLog.id"
      :dataSource="videoLogs"
      :pagination="pagination"
      :scroll="{ x: 700 }"
      size="small"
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
  </div>
</template>

<script>
// The API caps page size at 20, so every page is fetched to list the full log.
const PAGE_SIZE = 20;
const MAX_PAGES = 50;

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
      isLoading: false,
      loadFailed: false,
      requestId: 0,
      columns: [
        {
          title: this.$t('time'),
          width: '18%',
          dataIndex: 'added',
          scopedSlots: { customRender: 'added' },
          sorter: (a, b) => a.added - b.added || a.id - b.id,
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
      ],
      pagination: {
        size: 'middle',
        pageSize: 10,
        showTotal: total => this.$t('pagi_total', { total }),
      },
    }
  },
  watch: {
    aid: function (newAid) {
      this.fetchVideoLogs(newAid);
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
    fetchPage: function (aid, pn) {
      return this.$http.get('video/log', { params: { aid, pn, ps: PAGE_SIZE } });
    },
    fetchVideoLogs: function (aid) {
      const requestId = ++this.requestId;
      this.isLoading = true;
      this.loadFailed = false;

      const that = this;
      this.fetchPage(aid, 1)
        .then(function (response) {
          const firstPage = Array.isArray(response.data) ? response.data : [];
          const totalCount = parseInt(response.headers['x-total-count']) || firstPage.length;
          const pageCount = Math.min(Math.ceil(totalCount / PAGE_SIZE), MAX_PAGES);
          const requests = [];
          for (let pn = 2; pn <= pageCount; pn++) {
            requests.push(that.fetchPage(aid, pn));
          }
          return Promise.all(requests).then(function (responses) {
            return responses.reduce(function (logs, res) {
              return logs.concat(Array.isArray(res.data) ? res.data : []);
            }, firstPage);
          });
        })
        .then(function (logs) {
          if (requestId !== that.requestId) {
            return;
          }
          const seen = {};
          that.videoLogs = logs
            .filter(function (log) {
              if (seen[log.id]) {
                return false;
              }
              seen[log.id] = true;
              return true;
            })
            .sort((a, b) => a.added - b.added || a.id - b.id);
        })
        .catch(function (error) {
          console.log(error);
          if (requestId === that.requestId) {
            that.videoLogs = [];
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
    this.fetchVideoLogs(this.aid);
  }
}
</script>

<style scoped>
.log-value {
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
