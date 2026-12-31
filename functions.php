<?php

//ADD CUSTOM LOGO TO WORDPRESS LOGIN SCREEN
add_action( 'login_enqueue_scripts', 'my_login_logo' );
function my_login_logo() { ?>
    <style type="text/css">
        #login h1 a, .login h1 a {
            background-image: url(<?php echo get_stylesheet_directory_uri(); ?>/images/RK-Logo-V2.png);
            padding-bottom: 15px;
            background-size: 200px;
            background-position: center center;
            width: 200px;
        }
    </style>
<?php }

add_filter( 'login_headerurl', 'my_login_logo_url' );
function my_login_logo_url() {
    return home_url();
}

add_filter( 'login_headertitle', 'my_login_logo_url_title' );
function my_login_logo_url_title() {
    return 'Richard Kim MD';
}

/*
 * Redirect non-logged-in users away from the dashboard page
 */
function rk_protect_dashboard_page() {
    if ( is_page( 'dashboard' ) && ! is_user_logged_in() ) {
        wp_redirect( wp_login_url( get_permalink() ) );
        exit;
    }
}
add_action( 'template_redirect', 'rk_protect_dashboard_page' );

/**
 * Redirect all users to dashboard after login
 */
function rk_login_redirect( $redirect_to, $request, $user ) {
    return 'https://dashboard.richardkimmedicine.com/dashboard';
}
add_filter( 'login_redirect', 'rk_login_redirect', 10, 3 );


/**
 * Enqueue Ad Dashboard Scripts and Styles
 */
function enqueue_ad_dashboard_assets() {

    // GSAP from CDN
    wp_enqueue_script(
        'gsap',
        'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js',
        array(),
        '3.12.5',
        true
    );

    // Main dashboard script
    // VERSION BUMPED: 1.1.7 -> 1.1.8 (sidebar update)
    wp_enqueue_script(
        'ad-dashboard-script',
        get_stylesheet_directory_uri() . '/js/dashboard-script.js',
        array('gsap'),
        '1.3.1',
        true
    );

	// Leads Panel enqueue script
	wp_enqueue_script( 'leads-panel', get_stylesheet_directory_uri() . '/js/leads-panel.js', array('jquery', 'ad-dashboard-script', 'dashboard-chart'), '1.1.1', true );


    // Pass PHP variables to JS
    // displayName added: populates sidebar footer with logged-in user's name
    wp_localize_script( 'ad-dashboard-script', 'dashboardConfig', array(
        'ajaxUrl'       => admin_url( 'admin-ajax.php' ),
        'nonce'         => wp_create_nonce( 'dashboard_nonce' ),
        'n8nWebhookUrl' => 'YOUR_ACTUAL_N8N_WEBHOOK_URL_HERE',
        'displayName'   => is_user_logged_in() ? wp_get_current_user()->display_name : '',
    ) );
}
add_action( 'wp_enqueue_scripts', 'enqueue_ad_dashboard_assets' );


function enqueue_apexcharts() {
    wp_enqueue_script(
        'apexcharts',
        'https://cdn.jsdelivr.net/npm/apexcharts@3.46.0/dist/apexcharts.min.js',
        array(),
        '3.46.0',
        true
    );
}
add_action( 'wp_enqueue_scripts', 'enqueue_apexcharts' );


// Chart script
// VERSION BUMPED: 1.4.6 -> 1.4.7 (sidebar update)
function enqueue_dashboard_chart_script() {
    wp_enqueue_script(
        'dashboard-chart',
        get_stylesheet_directory_uri() . '/js/dashboard-charts.js',
        array( 'apexcharts', 'ad-dashboard-script' ),
        '1.7.1',
        true
    );

    wp_localize_script( 'dashboard-chart', 'dashboardConfig', array(
        'ajaxUrl' => admin_url( 'admin-ajax.php' ),
        'nonce'   => wp_create_nonce( 'dashboard_nonce' ),
		'displayName' => is_user_logged_in() ? wp_get_current_user()->display_name : '',
    ) );
}
add_action( 'wp_enqueue_scripts', 'enqueue_dashboard_chart_script' );


/**
 * Attribution Panel JS
 */
function enqueue_attribution_panel_script() {
    if ( ! is_page( 'dashboard' ) ) return;

    wp_enqueue_script(
        'attribution-panel',
        get_stylesheet_directory_uri() . '/js/attribution-panel.js',
        array( 'jquery', 'apexcharts', 'ad-dashboard-script' ),
        '1.2.4',
        true
    );
}
add_action( 'wp_enqueue_scripts', 'enqueue_attribution_panel_script' );


/**
 * Navbar JS — sidebar collapse, active states, username injection
 * Must load after ad-dashboard-script so navigateToSlide() exists to patch.
 */
function enqueue_navbar_script() {
    if ( ! is_page( 'dashboard' ) ) return;

    wp_enqueue_script(
        'rk-navbar',
        get_stylesheet_directory_uri() . '/js/navbar.js',
        array( 'gsap', 'ad-dashboard-script' ),
        '1.0.3',
        true
    );
}
add_action( 'wp_enqueue_scripts', 'enqueue_navbar_script' );


// =============================================================================
// SAVED DATA — settings for every source
// =============================================================================

define( 'RK_ALERT_EMAIL', 'zach@magnawebservices.com' );
define( 'RK_RERUN_WEBHOOK', 'https://automation.magnawebservices.com/webhook/rerun-dashboard-data' );
define( 'RK_STALE_AFTER', 25 * HOUR_IN_SECONDS );  // the nightly refresh was missed
define( 'RK_KEEP_FOR', 30 * DAY_IN_SECONDS );      // how long the last good data is kept

// 'rerun' is the value sent to n8n. The four stations are always refreshed together.
function rk_data_sources() {
    return array(
        'rk_cache_google_ads'       => array( 'label' => 'Google Ads',        'rerun' => 'google' ),
        'rk_cache_meta_ads'         => array( 'label' => 'Meta Ads',          'rerun' => 'meta' ),
        'rk_cache_wtla'             => array( 'label' => 'WTLA',              'rerun' => 'stations' ),
        'rk_cache_wkrl'             => array( 'label' => 'WKRL',              'rerun' => 'stations' ),
        'rk_cache_wktw'             => array( 'label' => 'WTKW',              'rerun' => 'stations' ),
        'rk_cache_wzun'             => array( 'label' => 'WZUN',              'rerun' => 'stations' ),
        'rk_cache_new_patients'     => array( 'label' => 'New Patient Leads', 'rerun' => 'leads' ),
        'rk_cache_website_sessions' => array( 'label' => 'Website Sessions',  'rerun' => 'sessions' ),
    );
}

function rk_cache_allowed_keys() {
    return array_keys( rk_data_sources() );
}

// Small record per source: when it was saved, how much, and the last problem.
function rk_source_status( $key ) {
    $status = get_option( 'rk_status_' . $key, array() );
    return array_merge( array( 'saved_at' => 0, 'rows' => 0, 'last_date' => '', 'error' => '', 'rerun_at' => 0, 'alerted_at' => 0 ), is_array( $status ) ? $status : array() );
}

function rk_update_source_status( $key, $changes ) {
    update_option( 'rk_status_' . $key, array_merge( rk_source_status( $key ), $changes ), false );
}

// Every dated row in a payload, whichever source it came from.
function rk_payload_dates( $payload ) {
    $groups = array();
    if ( isset( $payload['chartData']['campaigns'] ) ) {
        $groups = array_column( (array) $payload['chartData']['campaigns'], 'dailyBreakdown' );
    } elseif ( isset( $payload['orders'] ) ) {
        $groups = array_column( (array) $payload['orders'], 'dailyBreakdown' );
    } elseif ( isset( $payload['patients'] ) ) {
        $groups = array( $payload['patients'] );
    } elseif ( isset( $payload['sites'] ) ) {
        $groups = array_column( (array) $payload['sites'], 'daily' );
    }
    $dates = array();
    foreach ( $groups as $rows ) {
        foreach ( (array) $rows as $row ) {
            $time = isset( $row['date'] ) ? strtotime( $row['date'] ) : false;
            if ( $time ) $dates[] = gmdate( 'Y-m-d', $time );
        }
    }
    return $dates;
}


// =============================================================================
// SAVED DATA — Write Endpoint (called by n8n)
// =============================================================================

add_action( 'wp_ajax_nopriv_rk_set_dashboard_cache', 'rk_set_dashboard_cache' );
add_action( 'wp_ajax_rk_set_dashboard_cache',        'rk_set_dashboard_cache' );

function rk_set_dashboard_cache() {
    $secret = isset( $_POST['secret'] ) ? sanitize_text_field( $_POST['secret'] ) : '';
    if ( ! defined( 'RK_CACHE_SECRET' ) || ! hash_equals( RK_CACHE_SECRET, $secret ) ) {
        wp_send_json_error( array( 'message' => 'Unauthorized' ), 401 );
        return;
    }

    $cache_key = isset( $_POST['cache_key'] ) ? sanitize_text_field( $_POST['cache_key'] ) : '';
    if ( ! in_array( $cache_key, rk_cache_allowed_keys(), true ) ) {
        wp_send_json_error( array( 'message' => 'Invalid cache_key: ' . $cache_key ) );
        return;
    }

    $payload = json_decode( isset( $_POST['payload'] ) ? wp_unslash( $_POST['payload'] ) : '', true );
    $dates   = is_array( $payload ) ? rk_payload_dates( $payload ) : array();
    $rows    = count( $dates );
    $before  = get_transient( $cache_key ) !== false ? rk_source_status( $cache_key )['rows'] : 0;

    // Refuse bad data, so the last good data stays in place.
    $problem = '';
    if ( ! $rows ) {
        $problem = 'n8n sent no usable data.';
    } elseif ( $rows < $before / 2 ) {
        $problem = 'n8n sent only ' . $rows . ' rows; the saved data has ' . $before . '.';
    }
    if ( $problem ) {
        rk_update_source_status( $cache_key, array( 'error' => $problem, 'rerun_at' => 0 ) );
        wp_send_json_error( array( 'message' => 'Not saved: ' . $cache_key . '. ' . $problem ) );
        return;
    }

    // set_transient() also returns false when nothing changed, so check what is stored.
    set_transient( $cache_key, $payload, RK_KEEP_FOR );
    if ( get_transient( $cache_key ) === false ) {
        rk_update_source_status( $cache_key, array( 'error' => 'WordPress could not save the data.', 'rerun_at' => 0 ) );
        wp_send_json_error( array( 'message' => 'set_transient failed for: ' . $cache_key ) );
        return;
    }

    set_transient( $cache_key . '_cached_at', current_time( 'mysql' ), RK_KEEP_FOR );
    rk_update_source_status( $cache_key, array( 'saved_at' => time(), 'rows' => $rows, 'last_date' => max( $dates ), 'error' => '', 'rerun_at' => 0, 'alerted_at' => 0 ) );
    wp_send_json_success( array( 'message' => 'Cache set: ' . $cache_key, 'rows' => $rows, 'cached_at' => current_time( 'mysql' ) ) );
}


// =============================================================================
// SAVED DATA — Status Endpoint (used by the dashboard)
// =============================================================================

add_action( 'wp_ajax_rk_get_cache_status',        'rk_get_cache_status' );
add_action( 'wp_ajax_nopriv_rk_get_cache_status', 'rk_get_cache_status' );

function rk_get_cache_status() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $status = array();
    foreach ( rk_cache_allowed_keys() as $key ) {
        $cached_at      = get_transient( $key . '_cached_at' );
        $status[ $key ] = array(
            'cached'    => ( $cached_at !== false ),
            'cached_at' => $cached_at ? $cached_at : null,
        );
    }
    wp_send_json_success( $status );
}


// =============================================================================
// AJAX ENDPOINT — Website sessions (logged-in users only)
// =============================================================================

add_action( 'wp_ajax_fetch_website_sessions', 'rk_fetch_website_sessions' );

function rk_fetch_website_sessions() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_website_sessions' );
    if ( $cached === false ) {
        wp_send_json_error( array( 'message' => 'No website sessions saved yet' ) );
        return;
    }
    wp_send_json_success( $cached );
}


// =============================================================================
// FAILED DATA — hourly check, one email a day while something is out of date
// =============================================================================

add_action( 'init', 'rk_schedule_data_check' );
add_action( 'rk_check_data', 'rk_check_data' );

function rk_schedule_data_check() {
    if ( ! wp_next_scheduled( 'rk_check_data' ) ) {
        wp_schedule_event( time() + HOUR_IN_SECONDS, 'hourly', 'rk_check_data' );
    }
}

function rk_check_data() {
    $lines = array();
    $keys  = array();
    foreach ( rk_data_sources() as $key => $source ) {
        $s = rk_source_status( $key );
        if ( ! $s['saved_at'] || time() - $s['saved_at'] < RK_STALE_AFTER ) continue;  // not set up yet, or up to date
        if ( time() - $s['alerted_at'] < DAY_IN_SECONDS ) continue;                    // already emailed today
        $lines[] = $source['label'] . "\n  Last good data: " . wp_date( 'M j, Y g:i a', $s['saved_at'] )
                 . "\n  Reason: " . ( $s['error'] ? $s['error'] : 'No new data arrived. Look at the Executions list in n8n.' );
        $keys[]  = $key;
    }
    if ( ! $lines ) return;

    $sent = wp_mail(
        RK_ALERT_EMAIL,
        'RK Dashboard: data not updated (' . count( $lines ) . ')',
        "These sources missed their nightly update. The dashboard is still showing the last good data.\n\n"
        . implode( "\n\n", $lines ) . "\n\nRe-run them here:\n" . admin_url( 'tools.php?page=rk-data-status' )
    );
    if ( $sent ) {
        foreach ( $keys as $key ) rk_update_source_status( $key, array( 'alerted_at' => time() ) );
    }
}


// =============================================================================
// DATA STATUS PAGE — Tools > Dashboard Data (administrators only)
// =============================================================================

add_action( 'admin_menu', 'rk_add_data_status_page' );
add_action( 'admin_post_rk_rerun_source', 'rk_rerun_source' );
add_action( 'admin_post_rk_test_alert', 'rk_test_alert' );

function rk_add_data_status_page() {
    add_management_page( 'Dashboard Data', 'Dashboard Data', 'manage_options', 'rk-data-status', 'rk_render_data_status_page' );
}

function rk_data_status_redirect( $notice ) {
    wp_safe_redirect( add_query_arg( array( 'page' => 'rk-data-status', 'rk_notice' => $notice ), admin_url( 'tools.php' ) ) );
    exit;
}

function rk_rerun_source() {
    if ( ! current_user_can( 'manage_options' ) ) wp_die( 'Not allowed.' );
    check_admin_referer( 'rk_rerun_source' );

    $rerun = isset( $_POST['source'] ) ? sanitize_key( $_POST['source'] ) : '';
    $keys  = array_keys( wp_list_filter( rk_data_sources(), array( 'rerun' => $rerun ) ) );
    if ( ! $keys ) rk_data_status_redirect( 'unknown' );
    if ( ! defined( 'RK_N8N_KEY' ) ) rk_data_status_redirect( 'nokey' );

    // Mark as running first: a quick source can finish before n8n's reply gets back here.
    foreach ( $keys as $key ) rk_update_source_status( $key, array( 'rerun_at' => time(), 'error' => '' ) );

    $response = wp_remote_post( RK_RERUN_WEBHOOK, array(
        'timeout' => 20,
        'headers' => array( 'Content-Type' => 'application/json', 'X-RK-Key' => RK_N8N_KEY ),
        'body'    => wp_json_encode( array( 'source' => $rerun ) ),
    ) );
    if ( is_wp_error( $response ) || wp_remote_retrieve_response_code( $response ) !== 200 ) {
        $why = is_wp_error( $response ) ? $response->get_error_message() : 'HTTP ' . wp_remote_retrieve_response_code( $response );
        foreach ( $keys as $key ) rk_update_source_status( $key, array( 'rerun_at' => 0, 'error' => 'Could not start n8n: ' . $why ) );
        rk_data_status_redirect( 'failed' );
    }
    rk_data_status_redirect( 'started' );
}

function rk_test_alert() {
    if ( ! current_user_can( 'manage_options' ) ) wp_die( 'Not allowed.' );
    check_admin_referer( 'rk_test_alert' );
    $sent = wp_mail( RK_ALERT_EMAIL, 'RK Dashboard: test alert', 'This is a test. Failed-data emails will come from this address.' );
    rk_data_status_redirect( $sent ? 'mailed' : 'mailfailed' );
}

function rk_render_data_status_page() {
    $notices = array(
        'started'    => array( 'success', 'Re-run started. This page updates by itself.' ),
        'failed'     => array( 'error', 'n8n could not be started. See the reason in the table.' ),
        'nokey'      => array( 'error', 'RK_N8N_KEY is missing from wp-config.php.' ),
        'unknown'    => array( 'error', 'Unknown source.' ),
        'mailed'     => array( 'success', 'WordPress sent a test email to ' . RK_ALERT_EMAIL . '. Check that it arrived, including the spam folder.' ),
        'mailfailed' => array( 'error', 'WordPress could not send the test email.' ),
    );
    $notice  = isset( $_GET['rk_notice'] ) ? sanitize_key( $_GET['rk_notice'] ) : '';
    $running = false;

    echo '<div class="wrap"><h1>Dashboard Data</h1>';
    if ( isset( $notices[ $notice ] ) ) {
        echo '<div class="notice notice-' . esc_attr( $notices[ $notice ][0] ) . '"><p>' . esc_html( $notices[ $notice ][1] ) . '</p></div>';
    }
    echo '<p>Data refreshes every night. If a refresh fails, the dashboard keeps showing the last good data for up to 30 days.</p>';
    echo '<table class="widefat striped" style="max-width:1000px"><thead><tr><th>Source</th><th>Status</th><th>Last saved</th><th>Data through</th><th>Rows</th><th></th></tr></thead><tbody>';

    foreach ( rk_data_sources() as $key => $source ) {
        $s   = rk_source_status( $key );
        $age = time() - $s['saved_at'];
        if ( $s['rerun_at'] && time() - $s['rerun_at'] < 15 * MINUTE_IN_SECONDS ) {
            $running = true;
            $status  = array( '#8a5a00', 'Running…' );
        } elseif ( $s['rerun_at'] ) {
            $status = array( '#b32d2e', 'Re-run did not finish. Look at the Executions list in n8n.' );
        } elseif ( $s['error'] ) {
            $status = array( '#b32d2e', $s['error'] );
        } elseif ( ! $s['saved_at'] ) {
            $status = array( '#646970', 'Nothing saved yet' );
        } elseif ( $age > RK_STALE_AFTER ) {
            $status = array( '#b32d2e', 'Missed its nightly update' );
        } else {
            $status = array( '#1b6b34', 'Up to date' );
        }
        echo '<tr><td><strong>' . esc_html( $source['label'] ) . '</strong></td>'
           . '<td style="color:' . esc_attr( $status[0] ) . '">' . esc_html( $status[1] ) . '</td>'
           . '<td>' . ( $s['saved_at'] ? esc_html( wp_date( 'M j, Y g:i a', $s['saved_at'] ) ) : '–' ) . '</td>'
           . '<td>' . ( $s['last_date'] ? esc_html( gmdate( 'M j, Y', strtotime( $s['last_date'] ) ) ) : '–' ) . '</td>'
           . '<td>' . ( $s['rows'] ? esc_html( number_format_i18n( $s['rows'] ) ) : '–' ) . '</td><td>'
           . '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">'
           . '<input type="hidden" name="action" value="rk_rerun_source"><input type="hidden" name="source" value="' . esc_attr( $source['rerun'] ) . '">';
        wp_nonce_field( 'rk_rerun_source' );
        echo '<button class="button">' . ( $source['rerun'] === 'stations' ? 'Re-run all stations' : 'Re-run' ) . '</button></form></td></tr>';
    }

    echo '</tbody></table><form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" style="margin-top:16px"><input type="hidden" name="action" value="rk_test_alert">';
    wp_nonce_field( 'rk_test_alert' );
    echo '<button class="button">Send a test email</button></form></div>';
    if ( $running ) {
        echo '<script>setTimeout(function(){ location.href = ' . wp_json_encode( admin_url( 'tools.php?page=rk-data-status' ) ) . '; }, 10000);</script>';
    }
}

// =============================================================================
// AJAX ENDPOINTS — Station data
// =============================================================================

function fetch_tvradio_ads_data() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_wkrl' );
    if ( $cached !== false ) {
        $ordersArray = array_values( $cached['orders'] );
        $totalAds = 0; $earliestDate = null; $latestDate = null;
        foreach ( $ordersArray as $order ) {
            $totalAds += $order['totalAds'];
            $s = strtotime( $order['dateRange']['start'] ); $e = strtotime( $order['dateRange']['end'] );
            if ( !$earliestDate || $s < strtotime( $earliestDate ) ) $earliestDate = $order['dateRange']['start'];
            if ( !$latestDate   || $e > strtotime( $latestDate ) )   $latestDate   = $order['dateRange']['end'];
        }
        wp_send_json_success( array( 'orders' => $ordersArray, 'summary' => array( 'totalAds' => $totalAds, 'orderCount' => count( $ordersArray ), 'dateRange' => array( 'start' => $earliestDate, 'end' => $latestDate ) ) ) );
        return;
    }
    $response = wp_remote_get( 'https://automation.magnawebservices.com/webhook/wkrl-data', array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error', 'type' => 'network_error' ) ); return; }
    $code = wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) { wp_send_json_error( array( 'message' => 'HTTP error', 'code' => $code, 'type' => 'http_error' ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE || !isset( $data['orders'] ) ) { wp_send_json_error( array( 'message' => 'Invalid response', 'type' => 'json_error' ) ); return; }
    $ordersArray = array_values( $data['orders'] );
    $totalAds = 0; $earliestDate = null; $latestDate = null;
    foreach ( $ordersArray as $order ) {
        $totalAds += $order['totalAds'];
        $s = strtotime( $order['dateRange']['start'] ); $e = strtotime( $order['dateRange']['end'] );
        if ( !$earliestDate || $s < strtotime( $earliestDate ) ) $earliestDate = $order['dateRange']['start'];
        if ( !$latestDate   || $e > strtotime( $latestDate ) )   $latestDate   = $order['dateRange']['end'];
    }
    wp_send_json_success( array( 'orders' => $ordersArray, 'summary' => array( 'totalAds' => $totalAds, 'orderCount' => count( $ordersArray ), 'dateRange' => array( 'start' => $earliestDate, 'end' => $latestDate ) ) ) );
}
add_action( 'wp_ajax_fetch_tvradio_ads',        'fetch_tvradio_ads_data' );
add_action( 'wp_ajax_nopriv_fetch_tvradio_ads', 'fetch_tvradio_ads_data' );


function fetch_wtla_ads_data() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_wtla' );
    if ( $cached !== false ) {
        $ordersArray = array_values( $cached['orders'] );
        $totalAds = 0; $earliestDate = null; $latestDate = null;
        foreach ( $ordersArray as $order ) {
            $totalAds += $order['totalAds'];
            $s = strtotime( $order['dateRange']['start'] ); $e = strtotime( $order['dateRange']['end'] );
            if ( !$earliestDate || $s < strtotime( $earliestDate ) ) $earliestDate = $order['dateRange']['start'];
            if ( !$latestDate   || $e > strtotime( $latestDate ) )   $latestDate   = $order['dateRange']['end'];
        }
        wp_send_json_success( array( 'orders' => $ordersArray, 'summary' => array( 'totalAds' => $totalAds, 'orderCount' => count( $ordersArray ), 'dateRange' => array( 'start' => $earliestDate, 'end' => $latestDate ) ) ) );
        return;
    }
    $response = wp_remote_get( 'https://automation.magnawebservices.com/webhook/wtla-data', array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error', 'type' => 'network_error' ) ); return; }
    $code = wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) { wp_send_json_error( array( 'message' => 'HTTP error', 'code' => $code, 'type' => 'http_error' ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE || !isset( $data['orders'] ) ) { wp_send_json_error( array( 'message' => 'Invalid response', 'type' => 'json_error' ) ); return; }
    $ordersArray = array_values( $data['orders'] );
    $totalAds = 0; $earliestDate = null; $latestDate = null;
    foreach ( $ordersArray as $order ) {
        $totalAds += $order['totalAds'];
        $s = strtotime( $order['dateRange']['start'] ); $e = strtotime( $order['dateRange']['end'] );
        if ( !$earliestDate || $s < strtotime( $earliestDate ) ) $earliestDate = $order['dateRange']['start'];
        if ( !$latestDate   || $e > strtotime( $latestDate ) )   $latestDate   = $order['dateRange']['end'];
    }
    wp_send_json_success( array( 'orders' => $ordersArray, 'summary' => array( 'totalAds' => $totalAds, 'orderCount' => count( $ordersArray ), 'dateRange' => array( 'start' => $earliestDate, 'end' => $latestDate ) ) ) );
}
add_action( 'wp_ajax_fetch_wtla_ads',        'fetch_wtla_ads_data' );
add_action( 'wp_ajax_nopriv_fetch_wtla_ads', 'fetch_wtla_ads_data' );


function fetch_wktw_ads_data() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_wktw' );
    if ( $cached !== false ) {
        $ordersArray = array_values( $cached['orders'] );
        $totalAds = 0; $earliestDate = null; $latestDate = null;
        foreach ( $ordersArray as $order ) {
            $totalAds += $order['totalAds'];
            $s = strtotime( $order['dateRange']['start'] ); $e = strtotime( $order['dateRange']['end'] );
            if ( !$earliestDate || $s < strtotime( $earliestDate ) ) $earliestDate = $order['dateRange']['start'];
            if ( !$latestDate   || $e > strtotime( $latestDate ) )   $latestDate   = $order['dateRange']['end'];
        }
        wp_send_json_success( array( 'orders' => $ordersArray, 'summary' => array( 'totalAds' => $totalAds, 'orderCount' => count( $ordersArray ), 'dateRange' => array( 'start' => $earliestDate, 'end' => $latestDate ) ) ) );
        return;
    }
    $response = wp_remote_get( 'https://automation.magnawebservices.com/webhook/wktw-data', array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error', 'type' => 'network_error' ) ); return; }
    $code = wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) { wp_send_json_error( array( 'message' => 'HTTP error', 'code' => $code, 'type' => 'http_error' ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE || !isset( $data['orders'] ) ) { wp_send_json_error( array( 'message' => 'Invalid response', 'type' => 'json_error' ) ); return; }
    $ordersArray = array_values( $data['orders'] );
    $totalAds = 0; $earliestDate = null; $latestDate = null;
    foreach ( $ordersArray as $order ) {
        $totalAds += $order['totalAds'];
        $s = strtotime( $order['dateRange']['start'] ); $e = strtotime( $order['dateRange']['end'] );
        if ( !$earliestDate || $s < strtotime( $earliestDate ) ) $earliestDate = $order['dateRange']['start'];
        if ( !$latestDate   || $e > strtotime( $latestDate ) )   $latestDate   = $order['dateRange']['end'];
    }
    wp_send_json_success( array( 'orders' => $ordersArray, 'summary' => array( 'totalAds' => $totalAds, 'orderCount' => count( $ordersArray ), 'dateRange' => array( 'start' => $earliestDate, 'end' => $latestDate ) ) ) );
}
add_action( 'wp_ajax_fetch_wktw_ads',        'fetch_wktw_ads_data' );
add_action( 'wp_ajax_nopriv_fetch_wktw_ads', 'fetch_wktw_ads_data' );


function fetch_wzun_ads_data() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_wzun' );
    if ( $cached !== false ) {
        $ordersArray = array_values( $cached['orders'] );
        $totalAds = 0; $earliestDate = null; $latestDate = null;
        foreach ( $ordersArray as $order ) {
            $totalAds += $order['totalAds'];
            $s = strtotime( $order['dateRange']['start'] ); $e = strtotime( $order['dateRange']['end'] );
            if ( !$earliestDate || $s < strtotime( $earliestDate ) ) $earliestDate = $order['dateRange']['start'];
            if ( !$latestDate   || $e > strtotime( $latestDate ) )   $latestDate   = $order['dateRange']['end'];
        }
        wp_send_json_success( array( 'orders' => $ordersArray, 'summary' => array( 'totalAds' => $totalAds, 'orderCount' => count( $ordersArray ), 'dateRange' => array( 'start' => $earliestDate, 'end' => $latestDate ) ) ) );
        return;
    }
    $response = wp_remote_get( 'https://automation.magnawebservices.com/webhook/wzun-data', array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error', 'type' => 'network_error' ) ); return; }
    $code = wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) { wp_send_json_error( array( 'message' => 'HTTP error', 'code' => $code, 'type' => 'http_error' ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE || !isset( $data['orders'] ) ) { wp_send_json_error( array( 'message' => 'Invalid response', 'type' => 'json_error' ) ); return; }
    $ordersArray = array_values( $data['orders'] );
    $totalAds = 0; $earliestDate = null; $latestDate = null;
    foreach ( $ordersArray as $order ) {
        $totalAds += $order['totalAds'];
        $s = strtotime( $order['dateRange']['start'] ); $e = strtotime( $order['dateRange']['end'] );
        if ( !$earliestDate || $s < strtotime( $earliestDate ) ) $earliestDate = $order['dateRange']['start'];
        if ( !$latestDate   || $e > strtotime( $latestDate ) )   $latestDate   = $order['dateRange']['end'];
    }
    wp_send_json_success( array( 'orders' => $ordersArray, 'summary' => array( 'totalAds' => $totalAds, 'orderCount' => count( $ordersArray ), 'dateRange' => array( 'start' => $earliestDate, 'end' => $latestDate ) ) ) );
}
add_action( 'wp_ajax_fetch_wzun_ads',        'fetch_wzun_ads_data' );
add_action( 'wp_ajax_nopriv_fetch_wzun_ads', 'fetch_wzun_ads_data' );


// =============================================================================
// AJAX ENDPOINTS — Google Ads
// =============================================================================

function fetch_google_ads_campaigns() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_google_ads' );
    if ( $cached !== false ) { wp_send_json_success( $cached ); return; }
    $response = wp_remote_get( 'https://automation.magnawebservices.com/webhook/google-ads-campaigns', array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error: ' . $response->get_error_message(), 'type' => 'network_error' ) ); return; }
    $code = wp_remote_retrieve_response_code( $response );
    $body = wp_remote_retrieve_body( $response );
    error_log( 'Google Ads Response Code: ' . $code );
    if ( $code !== 200 ) { wp_send_json_error( array( 'message' => 'HTTP error', 'code' => $code, 'body' => $body, 'type' => 'http_error' ) ); return; }
    $data = json_decode( $body, true );
    if ( json_last_error() !== JSON_ERROR_NONE ) { wp_send_json_error( array( 'message' => 'JSON error: ' . json_last_error_msg(), 'type' => 'json_error' ) ); return; }
    if ( !isset( $data['campaigns'] ) ) { wp_send_json_error( array( 'message' => 'No campaigns found', 'type' => 'invalid_structure', 'data' => $data ) ); return; }
    wp_send_json_success( $data );
}
add_action( 'wp_ajax_fetch_google_ads_campaigns',        'fetch_google_ads_campaigns' );
add_action( 'wp_ajax_nopriv_fetch_google_ads_campaigns', 'fetch_google_ads_campaigns' );


function fetch_google_campaign_metrics() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $campaign_id = isset( $_POST['campaign_id'] ) ? sanitize_text_field( $_POST['campaign_id'] ) : '';
    $days        = isset( $_POST['days'] )        ? intval( $_POST['days'] )                      : 30;
    if ( empty( $campaign_id ) ) { wp_send_json_error( array( 'message' => 'Campaign ID required' ) ); return; }
    $url = 'https://automation.magnawebservices.com/webhook/google-campaign-metrics?campaign_id=' . urlencode( $campaign_id );
    if ( $days !== -1 ) $url .= '&days=' . $days;
    $response = wp_remote_get( $url, array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error' ) ); return; }
    $code = wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) { wp_send_json_error( array( 'message' => 'HTTP error', 'code' => $code ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE ) { wp_send_json_error( array( 'message' => 'JSON error' ) ); return; }
    wp_send_json_success( $data );
}
add_action( 'wp_ajax_fetch_google_campaign_metrics',        'fetch_google_campaign_metrics' );
add_action( 'wp_ajax_nopriv_fetch_google_campaign_metrics', 'fetch_google_campaign_metrics' );


function fetch_google_ads_summary() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_google_ads' );
    if ( $cached !== false ) { wp_send_json_success( $cached ); return; }
    $response = wp_remote_get( 'https://automation.magnawebservices.com/webhook/google-ads-campaigns', array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error', 'type' => 'network_error' ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE || !isset( $data['campaigns'] ) ) { wp_send_json_error( array( 'message' => 'Invalid response', 'type' => 'invalid_structure' ) ); return; }
    wp_send_json_success( $data );
}
add_action( 'wp_ajax_fetch_google_ads_summary',        'fetch_google_ads_summary' );
add_action( 'wp_ajax_nopriv_fetch_google_ads_summary', 'fetch_google_ads_summary' );


// =============================================================================
// AJAX ENDPOINTS — Meta / Facebook Ads
// =============================================================================

function fetch_facebook_ads_data() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_meta_ads' );
    if ( $cached !== false ) { wp_send_json_success( $cached ); return; }
    $response = wp_remote_get( 'https://automation.magnawebservices.com/webhook/facebook-ads-data', array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error', 'type' => 'network_error' ) ); return; }
    $code = wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) { wp_send_json_error( array( 'message' => 'HTTP error', 'code' => $code, 'type' => 'http_error' ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE ) { wp_send_json_error( array( 'message' => 'JSON error', 'type' => 'json_error' ) ); return; }
    wp_send_json_success( $data );
}
add_action( 'wp_ajax_fetch_facebook_ads',        'fetch_facebook_ads_data' );
add_action( 'wp_ajax_nopriv_fetch_facebook_ads', 'fetch_facebook_ads_data' );


function fetch_facebook_campaign_adsets_data() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $campaign_id = isset( $_POST['campaign_id'] ) ? sanitize_text_field( $_POST['campaign_id'] ) : '';
    $days        = isset( $_POST['days'] )        ? intval( $_POST['days'] )                      : 30;
    error_log( "Facebook Ad Sets Request - Campaign: {$campaign_id}, Days: {$days}" );
    if ( empty( $campaign_id ) ) { wp_send_json_error( array( 'message' => 'Campaign ID required' ) ); return; }
    $webhook_url = add_query_arg( array( 'campaign_id' => $campaign_id, 'days' => $days ), 'https://automation.magnawebservices.com/webhook/facebook-campaign-adsets' );
    $response = wp_remote_get( $webhook_url, array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error: ' . $response->get_error_message(), 'type' => 'network_error' ) ); return; }
    $code = wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) { wp_send_json_error( array( 'message' => 'HTTP error', 'code' => $code, 'type' => 'http_error' ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE ) { wp_send_json_error( array( 'message' => 'JSON error: ' . json_last_error_msg(), 'type' => 'json_error' ) ); return; }
    wp_send_json_success( $data );
}
add_action( 'wp_ajax_fetch_facebook_campaign_adsets',        'fetch_facebook_campaign_adsets_data' );
add_action( 'wp_ajax_nopriv_fetch_facebook_campaign_adsets', 'fetch_facebook_campaign_adsets_data' );


function fetch_facebook_ads_summary() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_meta_ads' );
    if ( $cached !== false ) { wp_send_json_success( $cached ); return; }
    $response = wp_remote_get( 'https://automation.magnawebservices.com/webhook/facebook-ads-data', array( 'timeout' => 30, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error', 'type' => 'network_error' ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE || !isset( $data['campaigns'] ) ) { wp_send_json_error( array( 'message' => 'Invalid response', 'type' => 'invalid_structure' ) ); return; }
    wp_send_json_success( $data );
}
add_action( 'wp_ajax_fetch_facebook_ads_summary',        'fetch_facebook_ads_summary' );
add_action( 'wp_ajax_nopriv_fetch_facebook_ads_summary', 'fetch_facebook_ads_summary' );

// =============================================================================
// AJAX ENDPOINTS — Daily Ad Spend (Leads & Spend Panel) - Google and Meta 
// =============================================================================

function fetch_daily_ad_spend() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );

    $start_date = isset( $_POST['startDate'] ) ? sanitize_text_field( $_POST['startDate'] ) : '';
    $end_date   = isset( $_POST['endDate'] )   ? sanitize_text_field( $_POST['endDate'] )   : '';

    if ( empty( $start_date ) || empty( $end_date ) ) {
        wp_send_json_error( array(
            'message' => 'Start date and end date are required',
            'type'    => 'missing_params'
        ));
        return;
    }

    $webhook_url = add_query_arg( array(
        'startDate' => $start_date,
        'endDate'   => $end_date
    ), 'https://automation.magnawebservices.com/webhook/daily-ad-spend' );

    $response = wp_remote_get( $webhook_url, array(
        'timeout'   => 60,
        'sslverify' => true,
        'headers'   => array( 'Accept' => 'application/json' )
    ));

    if ( is_wp_error( $response ) ) {
        wp_send_json_error( array(
            'message' => 'Network error: ' . $response->get_error_message(),
            'type'    => 'network_error'
        ));
        return;
    }

    $code = wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) {
        wp_send_json_error( array(
            'message' => 'HTTP error',
            'code'    => $code,
            'type'    => 'http_error'
        ));
        return;
    }

    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE ) {
        wp_send_json_error( array(
            'message' => 'JSON error: ' . json_last_error_msg(),
            'type'    => 'json_error'
        ));
        return;
    }

    wp_send_json_success( $data );
}
add_action( 'wp_ajax_fetch_daily_ad_spend',        'fetch_daily_ad_spend' );
add_action( 'wp_ajax_nopriv_fetch_daily_ad_spend', 'fetch_daily_ad_spend' );


// =============================================================================
// AJAX ENDPOINTS — New Patient Leads
// =============================================================================

add_action( 'wp_ajax_fetch_new_patients',        'fetch_new_patients_callback' );
add_action( 'wp_ajax_nopriv_fetch_new_patients', 'fetch_new_patients_callback' );

function fetch_new_patients_callback() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $cached = get_transient( 'rk_cache_new_patients' );
    if ( $cached !== false ) { wp_send_json_success( $cached ); return; }
    $response = wp_remote_post( 'https://automation.magnawebservices.com/webhook/new-patients', array(
        'timeout' => 30,
        'headers' => array( 'Content-Type' => 'application/json' ),
        'body'    => json_encode( array() ),
    ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( 'Webhook request failed: ' . $response->get_error_message() ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( ! $data ) { wp_send_json_error( 'Invalid JSON response from webhook' ); return; }
    wp_send_json_success( $data );
}


// =============================================================================
// AJAX ENDPOINTS — Commercial Attribution
// =============================================================================

function fetch_commercial_attribution() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    $date    = isset( $_POST['date'] )    ? sanitize_text_field( $_POST['date'] )    : '';
    $station = isset( $_POST['station'] ) ? sanitize_text_field( $_POST['station'] ) : '';
    if ( empty( $date ) || empty( $station ) ) { wp_send_json_error( array( 'message' => 'Date and station are required', 'type' => 'missing_params' ) ); return; }
    $webhook_url = add_query_arg( array( 'date' => $date, 'station' => $station ), 'https://automation.magnawebservices.com/webhook/ga4-attribution' );
    $response = wp_remote_get( $webhook_url, array( 'timeout' => 60, 'sslverify' => true, 'headers' => array( 'Accept' => 'application/json' ) ) );
    if ( is_wp_error( $response ) ) { wp_send_json_error( array( 'message' => 'Network error: ' . $response->get_error_message(), 'type' => 'network_error' ) ); return; }
    $code = wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) { wp_send_json_error( array( 'message' => 'HTTP error', 'code' => $code, 'type' => 'http_error' ) ); return; }
    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( json_last_error() !== JSON_ERROR_NONE ) { wp_send_json_error( array( 'message' => 'JSON error: ' . json_last_error_msg(), 'type' => 'json_error' ) ); return; }
    wp_send_json_success( $data );
}
add_action( 'wp_ajax_fetch_commercial_attribution',        'fetch_commercial_attribution' );
add_action( 'wp_ajax_nopriv_fetch_commercial_attribution', 'fetch_commercial_attribution' );


/**
 * Alias — redirects to campaigns endpoint
 */
function fetch_google_ads_data() {
    check_ajax_referer( 'dashboard_nonce', 'nonce' );
    fetch_google_ads_campaigns();
}
add_action( 'wp_ajax_fetch_google_ads',        'fetch_google_ads_data' );
add_action( 'wp_ajax_nopriv_fetch_google_ads', 'fetch_google_ads_data' );

