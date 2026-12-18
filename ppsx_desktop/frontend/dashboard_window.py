from backend.pipeline import collect_and_match_weather_for_sample


def create_main_window(db):
    from PySide6.QtCore import Qt  # type: ignore
    from PySide6.QtWidgets import (  # type: ignore
        QComboBox,
        QLabel,
        QLineEdit,
        QMainWindow,
        QPushButton,
        QTabWidget,
        QVBoxLayout,
        QWidget,
        QHBoxLayout,
        QTableWidget,
        QTableWidgetItem,
    )
    from weather.bangladesh_locations import (
        BANGLADESH_DIVISIONS,
        find_district_entry,
        get_districts_by_division,
        get_upazilas_by_district,
    )

    class PpsxMainWindow(QMainWindow):
        def __init__(self):
            super().__init__()
            self.setWindowTitle("PPS-X — AI Plant Protection & Diagnostic System (Offline Desktop)")
            self.resize(1280, 820)
            self.setStyleSheet(
                """
                QMainWindow, QWidget { background-color: #060911; color: #E2E8F0; font-family: 'Segoe UI', sans-serif; }
                QTabWidget::pane { border: 1px solid #1E3050; background-color: #0B111E; }
                QTabBar::tab { background: #070B14; color: #94A3B8; padding: 10px 18px; border: 1px solid #1E3050; }
                QTabBar::tab:selected { background: #0F1D30; color: #00FF88; border-bottom: 2px solid #00FF88; font-weight: bold; }
                QPushButton { background-color: #00FF88; color: #060911; font-weight: bold; padding: 8px 14px; border-radius: 4px; }
                QComboBox, QLineEdit { background-color: #070B14; color: #E2E8F0; border: 1px solid #1E3050; padding: 6px; border-radius: 4px; }
                QTableWidget { background-color: #070B14; gridline-color: #1E3050; border: 1px solid #1E3050; }
                """
            )

            root = QWidget()
            layout = QVBoxLayout(root)

            header = QHBoxLayout()
            title = QLabel("PPS-X DIAGNOSTIC COMMAND CENTER — OFFLINE DESKTOP")
            title.setStyleSheet("font-size: 18px; font-weight: bold; color: #00FF88;")
            status = QLabel("ESP32: DISCONNECTED  |  USB MICROSCOPE: DISCONNECTED  |  SQLITE: CONNECTED")
            status.setStyleSheet("font-family: Consolas, monospace; color: #38BDF8;")
            header.addWidget(title)
            header.addStretch()
            header.addWidget(status)
            layout.addLayout(header)

            tabs = QTabWidget()
            # Dashboard / Sample History Tab
            hist_tab = QWidget()
            hist_layout = QVBoxLayout(hist_tab)
            samples = db.list_samples()
            table = QTableWidget(len(samples), 5)
            table.setHorizontalHeaderLabels(["Sample ID", "Farm", "Field", "Crop", "Status"])
            for idx, s in enumerate(samples):
                table.setItem(idx, 0, QTableWidgetItem(s["id"]))
                table.setItem(idx, 1, QTableWidgetItem(s["farm_id"]))
                table.setItem(idx, 2, QTableWidgetItem(s["field_id"]))
                table.setItem(idx, 3, QTableWidgetItem(s["crop_name"]))
                table.setItem(idx, 4, QTableWidgetItem(s["status"]))
            hist_layout.addWidget(table)

            backup_btn = QPushButton("Create SQLite Backup")
            backup_btn.clicked.connect(lambda: db.backup_database())
            hist_layout.addWidget(backup_btn, alignment=Qt.AlignRight)

            # AI Diagnosis & Auto Weather Match Tab
            ai_tab = QWidget()
            ai_layout = QVBoxLayout(ai_tab)

            loc_row = QHBoxLayout()
            div_combo = QComboBox()
            div_combo.addItems(BANGLADESH_DIVISIONS)
            dist_combo = QComboBox()
            upz_combo = QComboBox()
            custom_upz_input = QLineEdit()
            custom_upz_input.setPlaceholderText("Add custom Upazila (optional)")

            def populate_districts(div_name: str):
                dist_combo.blockSignals(True)
                dist_combo.clear()
                dists = [d["name"] for d in get_districts_by_division(div_name)]
                dist_combo.addItems(dists)
                dist_combo.blockSignals(False)
                if dists:
                    populate_upazilas(dists[0])

            def populate_upazilas(dist_name: str):
                upz_combo.clear()
                upzs = [u["name"] for u in get_upazilas_by_district(dist_name)]
                saved = [c["name"] for c in db.list_custom_upazilas() if c["district"].lower() == dist_name.lower()]
                for s in saved:
                    if s not in upzs:
                        upzs.append(s)
                upz_combo.addItems(upzs)

            div_combo.currentTextChanged.connect(populate_districts)
            dist_combo.currentTextChanged.connect(populate_upazilas)
            populate_districts(BANGLADESH_DIVISIONS[0])

            loc_row.addWidget(QLabel("Division:"))
            loc_row.addWidget(div_combo)
            loc_row.addWidget(QLabel("District (64):"))
            loc_row.addWidget(dist_combo)
            loc_row.addWidget(QLabel("Upazila:"))
            loc_row.addWidget(upz_combo)
            loc_row.addWidget(custom_upz_input)
            ai_layout.addLayout(loc_row)

            wx_label = QLabel("AI Engine ready — open AI tab to auto-collect nearest meteorological station & match laptop telemetry.")
            wx_label.setWordWrap(True)
            wx_label.setStyleSheet("font-family: Consolas, monospace; color: #38BDF8; padding: 12px; border: 1px solid #1E3050;")
            ai_layout.addWidget(wx_label)

            def sync_active_weather(use_selector: bool = False):
                cur_samples = db.list_samples()
                if not cur_samples:
                    wx_label.setText("No samples in database yet. Create a sample first to sync nearest weather station.")
                    return
                smp = cur_samples[0]
                farm_row = db.conn.execute("SELECT division, district, upazila FROM farms WHERE id = ?", (smp["farm_id"],)).fetchone()
                sel_div = div_combo.currentText() if use_selector else (farm_row["division"] if farm_row and farm_row["division"] else None)
                sel_dist = dist_combo.currentText() if use_selector else (farm_row["district"] if farm_row else None)
                custom_upz = custom_upz_input.text().strip()
                if use_selector and custom_upz:
                    db.save_custom_upazila(custom_upz, sel_dist or "Dhaka", sel_div or "Dhaka")
                    sel_upz = custom_upz
                    populate_upazilas(sel_dist or "Dhaka")
                    custom_upz_input.clear()
                else:
                    sel_upz = upz_combo.currentText() if use_selector else (farm_row["upazila"] if farm_row else None)
                if not sel_div and sel_dist:
                    ent = find_district_entry(sel_dist)
                    sel_div = ent["division"] if ent else None

                from backend.pipeline import run_offline_diagnostic_pipeline
                rows = db.conn.execute(
                    "SELECT parameter, value FROM sensor_readings WHERE sample_id = ? ORDER BY recorded_at DESC",
                    (smp["id"],),
                ).fetchall()
                vals = {}
                for r in rows:
                    if r["parameter"] not in vals:
                        vals[r["parameter"]] = r["value"]
                diag = run_offline_diagnostic_pipeline(
                    db,
                    smp["id"],
                    smp["crop_name"],
                    vals.get("airTempC"),
                    vals.get("relativeHumidityPct"),
                    vals.get("soilTempC"),
                    vals.get("soilMoisturePct"),
                    vals.get("soilPh"),
                    vals.get("soilEcDsM"),
                    None,
                    district=sel_dist,
                    upazila=sel_upz,
                    division=sel_div,
                )
                wb = diag["weather_match"]
                st = wb["station"]
                obs = wb["observation"]
                mc = wb["match_comparison"]
                fs = wb["forecast_summary"]
                threats_txt = "\n".join(
                    f"  - [{t['severity']} | {t['onset_window']}] {t['title']}: {t['trigger_summary']}"
                    for t in fs.get("upcoming_threats", [])
                ) or "  - None detected over next 72h."
                abns_txt = "\n".join(
                    f"  - [{a['source_label']} | {a['severity']}] {a['title']} ({a['measured_value']})"
                    for a in diag.get("abnormalities", [])
                ) or "  - No plant/environment abnormalities flagged."
                wx_label.setText(
                    f"Sample {smp['id']} | Location: {sel_upz or '-'}, {sel_dist or '-'}, {sel_div or '-'} | Nearest Station: {st['station_id']} {st['station_name']} ({st['distance_km']} km · {st['match_basis']})\n"
                    f"Station Temp: {obs.get('air_temp_c')}°C | RH: {obs.get('relative_humidity_pct')}% | 24h Rain: {obs.get('rainfall_24h_mm')} mm\n"
                    f"Match Status: {mc['match_status']} — {mc['summary']}\n"
                    f"Field Forecast Status: {fs['overall_condition_status']} — {fs['summary']}\n\n"
                    f"Upcoming 72h Threats:\n{threats_txt}\n\n"
                    f"All Abnormalities (Device + Weather Station):\n{abns_txt}"
                )

            sync_btn = QPushButton("Collect Nearest Station for Selected Upazila + Detect Threats")
            sync_btn.clicked.connect(lambda: sync_active_weather(True))
            ai_layout.addWidget(sync_btn, alignment=Qt.AlignLeft)
            ai_layout.addStretch()

            tabs.addTab(hist_tab, "Command Center & Samples")
            tabs.addTab(ai_tab, "AI Diagnosis & Weather Match")
            tabs.currentChanged.connect(lambda i: sync_active_weather(False) if i == 1 else None)

            layout.addWidget(tabs)
            self.setCentralWidget(root)

    return PpsxMainWindow()
