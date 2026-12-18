import sys
from database.sqlite_manager import SQLiteManager


def main() -> int:
    db = SQLiteManager("data/ppsx_desktop.db")
    try:
        from PySide6.QtWidgets import QApplication  # type: ignore
        from frontend.dashboard_window import create_main_window

        app = QApplication(sys.argv)
        win = create_main_window(db)
        win.show()
        return app.exec()
    except ImportError as exc:
        print(f"PySide6 GUI dependency missing ({exc}). Install via: pip install -r requirements.txt")
        print(f"SQLite offline database initialized successfully with {len(db.list_samples())} samples.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
