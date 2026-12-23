import React from 'react';

export default function CadetFilterBar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search',
  yearFilter,
  onYearFilterChange,
  schoolFilter,
  onSchoolFilterChange,
  schoolOptions = [],
  resultCount,
  totalCount,
}) {
  return (
    <>
      <div className="search-bar" style={{ marginBottom: 12 }}>
        <input
          type="text"
          placeholder={searchPlaceholder}
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          className="search-input"
        />
        {typeof resultCount === 'number' && typeof totalCount === 'number' && (
          <span className="search-count">
            {resultCount} of {totalCount}
          </span>
        )}
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label>Year in NCC</label>
          <select value={yearFilter} onChange={e => onYearFilterChange(e.target.value)}>
            <option value="">All Years</option>
            <option value="1st">1st</option>
            <option value="2nd">2nd</option>
            <option value="3rd">3rd</option>
          </select>
        </div>
        <div className="form-group">
          <label>School</label>
          <select value={schoolFilter} onChange={e => onSchoolFilterChange(e.target.value)}>
            <option value="">All Schools</option>
            {schoolOptions.map(school => (
              <option key={school} value={school}>{school}</option>
            ))}
          </select>
        </div>
      </div>
    </>
  );
}
